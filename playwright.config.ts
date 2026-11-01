import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  // Reduced motion: animations (sweeps, springs, slides) never get in the way of exact measurements.
  // PW_CHROMIUM: use an already-installed browser (e.g. in a sandbox whose browser build differs).
  use: { trace: "on-first-retry", reducedMotion: "reduce", ...(process.env.PW_CHROMIUM ? { launchOptions: { executablePath: process.env.PW_CHROMIUM } } : {}) },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    { command: "npm run dev -w apps/reader", url: "http://localhost:5175", reuseExistingServer: !process.env.CI },
    { command: "npm run dev:site", url: "http://localhost:5179", reuseExistingServer: !process.env.CI },
  ],
});
