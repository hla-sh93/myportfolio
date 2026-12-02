import { defineConfig, devices } from "@playwright/test";

/**
 * Smoke tests against a production build (`npm run build` first).
 * They start `next start` themselves unless something already listens on
 * :3000. PLAYWRIGHT_CHROMIUM lets a machine with a preinstalled browser
 * skip `playwright install`.
 */
const executablePath = process.env.PLAYWRIGHT_CHROMIUM || undefined;

export default defineConfig({
  testDir: "./tests",
  timeout: 30_000,
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    baseURL: "http://localhost:3000",
    trace: "off",
    launchOptions: { executablePath },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], launchOptions: { executablePath } } },
    { name: "phone", use: { ...devices["Pixel 7"], launchOptions: { executablePath } } },
  ],
  webServer: {
    command: "npm run start",
    url: "http://localhost:3000/en",
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
