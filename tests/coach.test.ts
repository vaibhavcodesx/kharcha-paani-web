import { describe, expect, it } from "vitest";
import { saveBatch } from "@/lib/actions";
import { answerQuestion } from "@/lib/ask";
import { coach, coachKind, figuresAreGiven } from "@/lib/coach";
import { DEMO_TODAY, monthOf } from "@/lib/dates";
import { toDraft } from "@/lib/drafts";
import { monthExpenses, totalSpent } from "@/lib/ledger";
import { parseExpenses } from "@/lib/parser";
import { SAMPLE_TRANSCRIPT, seedLedger } from "@/lib/seed";

const seed = seedLedger();
const afterDemo = saveBatch(
  seed, "b",
  parseExpenses(SAMPLE_TRANSCRIPT, { today: DEMO_TODAY, friends: ["Aryan", "Meera"] }).map((c, i) => toDraft(c, seed, DEMO_TODAY, `${i}`)),
  DEMO_TODAY, 1,
);

describe("coaching questions", () => {
  it.each([
    ["Where did I overspend?", "overspend"], ["maine zyada kharcha kahan kiya", "overspend"],
    ["Where can I save?", "save"], ["paise kahan bacha sakta hoon", "save"],
    ["what should I do to avoid overspending", "avoid"], ["kharcha kaise kam karu", "avoid"],
    ["How did my month go?", "review"],
    ["Iss mahine food pe kitna kharcha hua?", null], ["how much did I spend", null],
  ])("%s", (question, kind) => expect(coachKind(question)).toBe(kind));

  it("has three earlier months to compare against, none of them in November", () => {
    for (const month of ["2026-08", "2026-09", "2026-10"]) expect(monthExpenses(seed, month)).toHaveLength(7);
    expect(totalSpent(monthExpenses(seed, monthOf(DEMO_TODAY)))).toBe(30000);
  });

  it("finds Food above its usual after the demo, with the entries behind it", () => {
    const answer = answerQuestion(afterDemo, "Where did I overspend?", DEMO_TODAY)!;
    expect(answer.text).toContain("Food is ₹520, ₹130 above your usual ₹390.");
    expect(answer.entries.map((e) => e.title).sort()).toEqual(["Canteen", "Chai", "Domino's"]);
  });

  it("says plainly when nothing is over", () => {
    expect(coach(seed, "overspend", DEMO_TODAY).text).toContain("Nothing is above its usual level");
  });

  it("gives advice that names figures, including what is owed", () => {
    const text = coach(afterDemo, "avoid", DEMO_TODAY).text;
    expect(text).toContain("₹130 past its usual ₹390");
    expect(text).toContain("₹300 for Aryan");
    expect(coach(afterDemo, "save", DEMO_TODAY).facts).not.toContain("pay back");
  });

  it("only ever states figures it computed", () => {
    for (const kind of ["overspend", "save", "avoid", "review"] as const) {
      const result = coach(afterDemo, kind, DEMO_TODAY);
      expect(figuresAreGiven(result.text, result.facts)).toBe(true);
    }
    expect(figuresAreGiven("Cut ₹999 on food", coach(afterDemo, "save", DEMO_TODAY).facts)).toBe(false);
  });
});
