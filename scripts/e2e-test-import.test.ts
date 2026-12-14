import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// The test node serves at most 100 companies (gl-node's `maxLedgers`), and
// the suite makes more than that. The `test` in `tests/e2e/companies.ts`
// removes each company a test made when the test ends, so every spec the
// node runs takes `test` from there, never straight from Playwright.

const specFolder = join(import.meta.dir, "..", "tests", "e2e", "app");
const specs = readdirSync(specFolder).filter((name) => name.endsWith(".spec.ts"));

test("there are specs to check", () => {
  expect(specs.length).toBeGreaterThan(0);
});

test.each(specs)("%s takes test from @tests/e2e/companies", (name) => {
  const source = readFileSync(join(specFolder, name), "utf8");
  const playwrightImport = /import \{([^}]*)\} from "@playwright\/test";/.exec(source)?.[1] ?? "";
  const importedFromPlaywright = playwrightImport.split(",").map((part) => part.trim());
  expect(importedFromPlaywright).not.toContain("test");
  expect(source).toMatch(/import \{[^}]*\btest\b[^}]*\} from "@tests\/e2e\/companies";/);
});
