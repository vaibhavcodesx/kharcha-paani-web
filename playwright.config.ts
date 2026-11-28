import { defineConfig, devices } from "@playwright/test";

// BASE_URL points the same demo at Docker or the deployed site. Without it, a local build is started.
const baseURL = process.env.BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  expect: { timeout: 30_000 },
  reporter: "list",
  use: {
    ...devices["Pixel 7"],
    baseURL,
    // Set to "msedge" or "chrome" to use an installed browser instead of Playwright's own.
    channel: process.env.BROWSER_CHANNEL || undefined,
    screenshot: "only-on-failure",
  },
  webServer: process.env.BASE_URL
    ? undefined
    : { command: "npm run start", url: baseURL, reuseExistingServer: true, timeout: 120_000 },
});
