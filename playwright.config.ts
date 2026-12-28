import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";
// These tests write. They may run against a local server or a deploy preview, never against the live site.
if (!/^http:\/\/localhost:|^https:\/\/(deploy-preview-\d+|build)--[a-z0-9-]+\.netlify\.app/.test(baseURL)) throw new Error(`Refusing to run write tests against ${baseURL}`);

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  fullyParallel: true,
  workers: 2,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "line",
  // Containers give /dev/shm 64 MB, and Chromium crashes when it runs out.
  use: { baseURL, trace: "retain-on-failure", launchOptions: { args: ["--disable-dev-shm-usage"] } },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "phone", use: { ...devices["Pixel 7"] }, grep: /@phone/ },
  ],
  webServer: process.env.E2E_BASE_URL ? undefined : { command: "npm run start", url: `${baseURL}/login`, reuseExistingServer: true, timeout: 60_000 },
});
