import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["{apps,packages,server}/**/src/**/*.test.{ts,tsx}", "tests/**/*.test.ts", "worker/**/*.test.js"],
    exclude: ["**/node_modules/**", "**/dist/**"],
  },
});
