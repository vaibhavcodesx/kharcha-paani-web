// The Round 2 demo, clicked through in a phone-sized browser. Runs against a local build,
// docker compose, or the deployed URL, with or without AI keys.

import { expect, test, type Page } from "@playwright/test";

const shot = (page: Page, name: string) =>
  process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }) : Promise.resolve();

const tab = (page: Page, name: string) => page.getByRole("navigation", { name: "Main" }).getByRole("button", { name }).click();

test("sample transcript to saved, settled and answered", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.getByTestId("spent")).toHaveText("₹300");
  await expect(page.getByTestId("i-owe")).toHaveText("₹0");
  await shot(page, "1-activity");

  // Review, edit a card, move away and back, then cancel: nothing is written.
  await page.getByRole("button", { name: "Try sample" }).click();
  await page.getByRole("button", { name: "Review", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Review expenses" });
  await expect(sheet.getByTestId("position")).toHaveText("1 of 2");
  const amount = sheet.getByLabel("Amount in rupees");
  const title = sheet.getByLabel("What for");
  await expect(amount).toHaveValue("600");
  await expect(sheet.getByRole("group", { name: "Paid by" }).getByRole("button", { name: "Aryan" })).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.getByTestId("share-me")).toHaveText("₹300");
  await expect(sheet.getByTestId("share-aryan")).toHaveText("₹300");
  // Who paid and each share are readable without scrolling the sheet.
  await expect(sheet.getByTestId("summary")).toHaveText("Aryan paid · You ₹300 · Aryan ₹300");
  await expect(sheet.getByTestId("summary")).toBeInViewport();
  await shot(page, "2-review-dinner");

  await title.fill("Dinner at Domino's");
  await sheet.getByRole("button", { name: "Next entry" }).click();
  await expect(sheet.getByTestId("position")).toHaveText("2 of 2");
  await expect(amount).toHaveValue("120");
  await expect(sheet.getByRole("group", { name: "Paid by" }).getByRole("button", { name: "You" })).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.getByRole("button", { name: "Just me" })).toHaveAttribute("aria-pressed", "true");
  await shot(page, "3-review-auto");
  await sheet.getByRole("button", { name: "Previous entry" }).click();
  await expect(title).toHaveValue("Dinner at Domino's");

  await sheet.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByTestId("spent")).toHaveText("₹300");
  await page.reload();
  await expect(page.getByTestId("spent")).toHaveText("₹300");

  // Review again and save once, even when tapped twice.
  await page.getByRole("button", { name: "Try sample" }).click();
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await expect(sheet.getByTestId("batch-total")).toHaveText("₹720");
  await sheet.getByRole("button", { name: "Save all 2" }).dblclick();
  await expect(sheet).toBeHidden();
  await expect(page.getByTestId("spent")).toHaveText("₹720");
  await expect(page.getByTestId("i-owe")).toHaveText("₹300");
  await shot(page, "4-saved");

  // Repay: the debt clears and spending stays.
  await tab(page, "Splits");
  const aryan = page.getByTestId("friend-aryan");
  await expect(aryan).toContainText("you owe ₹300");
  await shot(page, "5-splits");
  await aryan.getByRole("button", { name: "Settle" }).click();
  await page.getByRole("dialog", { name: "Record repayment" }).getByRole("button", { name: "Record repayment" }).click();
  await expect(aryan).toContainText("settled up");
  await tab(page, "Activity");
  await expect(page.getByTestId("spent")).toHaveText("₹720");

  await page.reload();
  await expect(page.getByTestId("spent")).toHaveText("₹720");
  await expect(page.getByTestId("i-owe")).toHaveText("₹0");
  await expect(page.getByText("You paid Aryan")).toBeVisible();

  await tab(page, "Insights");
  await expect(page.getByTestId("month-total")).toHaveText("₹720");
  await page.getByLabel("Your question").fill("Iss mahine food pe kitna kharcha hua?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByTestId("answer")).toContainText("₹520");
  await expect(page.getByTestId("answer-entries").locator(".item")).toHaveCount(3);
  await page.getByRole("button", { name: "Where did I overspend?" }).click();
  // Computed or worded by AI, the answer names the same figures.
  await expect(page.getByTestId("answer")).toContainText("Food");
  await expect(page.getByTestId("answer")).toContainText("₹130");
  await shot(page, "6-insights");
  expect(errors).toEqual([]);
});

test("manual entry, validation and a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 340, height: 700 });
  await page.goto("/");
  await page.getByRole("button", { name: "Add by hand" }).click();
  const sheet = page.getByRole("dialog", { name: "Review expenses" });
  await sheet.getByRole("button", { name: "Save", exact: true }).click();
  await expect(sheet.getByRole("alert")).toContainText("amount");
  await sheet.getByLabel("Amount in rupees").fill("100");
  await sheet.getByLabel("What for").fill("Snacks");
  await sheet.getByRole("button", { name: "Split it" }).click();
  await sheet.getByRole("checkbox", { name: /Aryan/ }).check();
  await sheet.getByRole("checkbox", { name: /Meera/ }).check();
  await expect(sheet.getByTestId("share-me")).toHaveText("₹33.34");
  await sheet.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByTestId("spent")).toHaveText("₹333.34");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("an AI outage falls back to the device, and a swipe moves between cards", async ({ page }) => {
  await page.route("**/api/status", (route) => route.fulfill({ json: { text: true, audio: false } }));
  await page.route("**/api/interpret", (route) => route.abort());
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Voice input" })).toBeVisible();
  await page.getByRole("button", { name: "Try sample" }).click();
  await page.getByRole("button", { name: "Review", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Review expenses" });
  await expect(sheet).toContainText("read on your device");
  await sheet.getByTestId("card").evaluate((card) => {
    const at = (x: number) => [new Touch({ identifier: 1, target: card, clientX: x, clientY: 300 })];
    card.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, touches: at(300), changedTouches: at(300) }));
    card.dispatchEvent(new TouchEvent("touchend", { bubbles: true, touches: [], changedTouches: at(100) }));
  });
  await expect(sheet.getByTestId("position")).toHaveText("2 of 2");
  await sheet.getByRole("button", { name: "Remove this entry" }).click();
  await expect(sheet.getByTestId("batch-total")).toHaveText("₹600");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(page.getByTestId("spent")).toHaveText("₹300");
});

test("the API rejects strangers and junk", async ({ request, baseURL }) => {
  const post = (data: unknown, origin?: string) =>
    request.post("/api/interpret", { data, headers: origin ? { origin } : {} });
  expect((await post({ text: "chai 40", today: "2026-11-28" })).status()).toBe(403);
  expect((await post({ text: "x".repeat(2000), today: "2026-11-28" }, baseURL)).status()).toBe(400);
  expect((await post({ audio: "A".repeat(2_000_000), today: "2026-11-28" }, baseURL)).status()).toBe(413);
  const status = await (await request.get("/api/status")).json();
  expect(Object.keys(status).sort()).toEqual(["audio", "text"]);
});
