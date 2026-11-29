import { spawn } from "node:child_process";
import { resolve } from "node:path";

// `bun run test:e2e`: Playwright, started from Bun so the environment Bun
// gives every script it runs (with the project's local settings) reaches
// the tests too: Playwright's own process would not get it. The bank tests
// need Plaid's sandbox credentials from there (docs/parity/banks.md). This
// file reads no settings file itself; it passes on its environment and
// Playwright's arguments.
const playwright = spawn(resolve(import.meta.dir, "../node_modules/.bin/playwright"), ["test", ...process.argv.slice(2)], { stdio: "inherit", env: process.env });

playwright.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
