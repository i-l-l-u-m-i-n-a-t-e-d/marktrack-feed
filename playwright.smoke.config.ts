import { defineConfig, devices } from "@playwright/test";

// Usage: SMOKE_URL=https://… npx playwright test -c playwright.smoke.config.ts
export default defineConfig({
  testDir: "tests/smoke",
  outputDir: "test-results",
  workers: 1, // one after the other: both edit the newest post
  reporter: "list",
  use: { baseURL: process.env.SMOKE_URL ?? "http://localhost:3000", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
});
