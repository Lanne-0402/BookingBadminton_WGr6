import { randomUUID } from "node:crypto";
import { defineConfig } from "@playwright/test";

const BACKEND_PORT = 5055;
const FRONTEND_PORT = 3055;

export default defineConfig({
  testDir: "./e2e",
  timeout: 45_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${FRONTEND_PORT}`,
    channel: process.env.CI ? undefined : "chrome",
    headless: true,
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "node tests/e2e-server.js",
      cwd: "../backend",
      url: `http://localhost:${BACKEND_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        E2E_BACKEND_PORT: String(BACKEND_PORT),
        CLIENT_URL: `http://localhost:${FRONTEND_PORT}`,
        JWT_ACCESS_SECRET: "tv3-e2e-access-secret",
      },
    },
    {
      command: `npx next dev -p ${FRONTEND_PORT}`,
      cwd: ".",
      url: `http://localhost:${FRONTEND_PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        NEXT_PUBLIC_API_URL: `http://localhost:${BACKEND_PORT}/api`,
        INTERNAL_API_URL: `http://localhost:${BACKEND_PORT}/__playwright/${randomUUID()}/api`,
        SITE_URL: `http://localhost:${FRONTEND_PORT}`,
        JWT_ACCESS_SECRET: "tv3-e2e-access-secret",
      },
    },
  ],
});
