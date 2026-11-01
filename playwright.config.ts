import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { trace: "on-first-retry" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    { command: "npm run dev -w apps/reader", url: "http://localhost:5175", reuseExistingServer: !process.env.CI },
    { command: "npm run dev:site", url: "http://localhost:5179", reuseExistingServer: !process.env.CI },
  ],
});
