import { defineConfig } from "@playwright/test";

const port = 3100;
const origin = "http://127.0.0.1:" + port;

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  workers: 2,
  reporter: "list",
  use: {
    baseURL: origin,
    browserName: "chromium",
    channel: process.env.TRACEOPS_BROWSER_CHANNEL || undefined,
    viewport: { width: 1440, height: 1024 },
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node scripts/start-test-server.mjs " + port,
    url: origin,
    timeout: 60_000,
    reuseExistingServer: false,
  },
});
