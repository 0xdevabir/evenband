import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

// A new throwaway database for each run, never ./data. Workers load this file again and inherit the variable.
process.env.E2E_DATABASE ??= path.join(mkdtempSync(path.join(tmpdir(), "evenband-e2e-")), "e2e.db");

/** Runs against the production build: run `pnpm build` first. */
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  forbidOnly: true,
  use: { baseURL: "http://localhost:3101", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "pnpm start",
    url: "http://localhost:3101/api/health",
    reuseExistingServer: false,
    env: { DATABASE_PATH: process.env.E2E_DATABASE, APP_ORIGIN: "", DEMO_ENABLED: "true", ALLOW_SIGNUP: "true" },
  },
});
