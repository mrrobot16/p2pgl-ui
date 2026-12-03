import { defineConfig, devices } from "@playwright/test";

import { APP_ORIGIN, APP_PORT, KIT_ORIGIN, KIT_PORT } from "@tests/e2e/settings";

/** The tests on the 10,000-entry company (`{ tag: "@large-books" }`). */
const LARGE_BOOKS = /@large-books/;

// Four projects:
// - "app": the static export, as it ships, against a real gl-node that the
//   global setup starts (tests/e2e/gl-node-harness.ts). Run `bun run build`
//   first; the web server only serves `out/`.
// - "kit": the development-only UI kit page under `next dev`, for the shell
//   and components that no built screen shows yet (the rail's flyout, the
//   All apps sub menu, overlays).
// - "large-books": the "app" tests tagged @large-books (the 10,000-entry
//   company), after "app" and "kit" and one at a time. Since gl-node 0.7.0
//   a heavy read no longer holds up the node's other requests
//   (docs/api-gaps.md item 18), but beside the other tests the load still
//   pushed some of their 5-second waits over (2026-12-02: 5 of 9 runs).
// - "budgets": the speed budgets (tests/e2e/app/budgets.spec.ts), after the
//   others and one at a time: they measure one person on a quiet machine,
//   which the other tests running beside them would not be.
export default defineConfig({
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  globalSetup: "tests/e2e/global-setup.ts",
  use: {
    trace: "retain-on-failure"
  },
  webServer: [
    {
      command: "bun tests/e2e/static-server.ts",
      url: APP_ORIGIN,
      env: { PORT: String(APP_PORT) },
      reuseExistingServer: false,
      timeout: 30_000
    },
    // `E2E_NO_KIT=1` leaves the kit's `next dev` out, for `--project=app` runs while another `next dev` holds this folder.
    ...(process.env.E2E_NO_KIT
      ? []
      : [
          {
            command: `bunx next dev --port ${KIT_PORT}`,
            url: `${KIT_ORIGIN}/dev/ui-kit`,
            reuseExistingServer: false,
            timeout: 120_000
          }
        ])
  ],
  projects: [
    {
      name: "app",
      testDir: "tests/e2e/app",
      testIgnore: "budgets.spec.ts",
      grepInvert: LARGE_BOOKS,
      use: { ...devices["Desktop Chrome"], baseURL: APP_ORIGIN }
    },
    {
      name: "kit",
      testDir: "tests/e2e/kit",
      use: { ...devices["Desktop Chrome"], baseURL: KIT_ORIGIN }
    },
    {
      name: "large-books",
      testDir: "tests/e2e/app",
      testIgnore: "budgets.spec.ts",
      grep: LARGE_BOOKS,
      dependencies: ["app", "kit"],
      workers: 1,
      use: { ...devices["Desktop Chrome"], baseURL: APP_ORIGIN }
    },
    {
      name: "budgets",
      testDir: "tests/e2e/app",
      testMatch: "budgets.spec.ts",
      dependencies: ["app", "kit", "large-books"],
      fullyParallel: false,
      use: { ...devices["Desktop Chrome"], baseURL: APP_ORIGIN }
    }
  ]
});
