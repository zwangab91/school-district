import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4173";
export default defineConfig({
  testDir: "./tests",
  testMatch: "*.spec.ts",
  workers: 2,
  webServer: {
    command:
      "npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort --bypass-lock",
    url: baseURL,
    gracefulShutdown: { signal: "SIGTERM", timeout: 3000 },
    timeout: 60000,
  },
  use: {
    baseURL,
    viewport: { width: 1440, height: 900 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  reporter: "line",
  timeout: 30000,
  expect: { timeout: 6000 },
});
