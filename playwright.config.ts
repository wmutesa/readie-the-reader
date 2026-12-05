import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  // Reduced motion: animations (sweeps, springs, slides) never get in the way of exact measurements.
  // PW_CHROMIUM: use an already-installed browser (e.g. in a sandbox whose browser build differs).
  use: { trace: "on-first-retry", reducedMotion: "reduce" },
  // WebKit (Safari's engine, which the macOS app also uses) runs when PW_WEBKIT=1, on GitHub's Macs.
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], ...(process.env.PW_CHROMIUM ? { launchOptions: { executablePath: process.env.PW_CHROMIUM } } : {}) } },
    ...(process.env.PW_FIREFOX ? [{ name: "firefox", use: { ...devices["Desktop Firefox"] } }] : []),
    ...(process.env.PW_WEBKIT ? [{ name: "webkit", use: { ...devices["Desktop Safari"] } }] : []),
  ],
  webServer: [
    { command: "npm run dev -w apps/reader", url: "http://localhost:5175/app/", reuseExistingServer: !process.env.CI },
    { command: "npm run dev:site", url: "http://localhost:5179", reuseExistingServer: !process.env.CI },
  ],
});
