import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";

import { grantKey, seedCompanies, type TestCompany } from "@tests/e2e/companies";
import { seededCompany } from "@tests/e2e/seeded-books";

// Settings › Company's Export data (docs/parity/export-data.md): the books
// as a Beancount file, saved and copied, with a read key.

const BOOKS_ADDRESS = /\/ledgers\/[^/]+\/ledger\.bean$/;

async function booksOnNode(company: TestCompany): Promise<string> {
  const response = await fetch(`${company.nodeUrl}/ledgers/${company.ledgerName}/ledger.bean`, { headers: { "X-Api-Key": company.key } });
  expect(response.status).toBe(200);
  return response.text();
}

async function openCard(page: Page, company: TestCompany): Promise<Locator> {
  await seedCompanies(page, [company]);
  await page.goto("/settings/company");
  const card = page.getByRole("region", { name: "Export data" });
  await expect(card.getByText("All your books as a .bean file, for your accountant or Beancount tools. It isn't a backup.")).toBeVisible();
  return card;
}

test("a read key downloads the books, named by the Company ID and today, and copies the same text", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const company = await grantKey(seededCompany("small"), "READ", "E2E Export reader");
  const books = await booksOnNode(company);
  expect(books).toContain("open Assets:");
  const asked: string[] = [];
  page.on("request", (request) => {
    if (BOOKS_ADDRESS.test(request.url()) && request.method() === "GET") asked.push(request.url());
  });
  const card = await openCard(page, company);
  // Company info has its answer, and the file wasn't asked for.
  await expect(page.getByRole("region", { name: "Company info" })).toContainText("None set");
  expect(asked).toEqual([]);

  const saving = page.waitForEvent("download");
  await card.getByRole("button", { name: "Download" }).click();
  const download = await saving;
  const today = await page.evaluate(() => {
    const now = new Date();
    return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
  });
  expect(download.suggestedFilename()).toBe(`${company.ledgerName}-${today}.bean`);
  expect(await readFile(await download.path(), "utf8")).toBe(books);
  await expect(page.getByText("Books downloaded")).toBeVisible();
  await expect(page.getByText(`${company.ledgerName}-${today}.bean`)).toBeVisible();

  await card.getByRole("button", { name: "Copy" }).click();
  await expect(page.getByText("Books copied")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(books);
  expect(asked).toHaveLength(2);
});

test("a node without the download says so: its real answer to an address it doesn't know", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-write"]);
  const card = await openCard(page, await grantKey(seededCompany("small"), "READ", "E2E Export old node"));
  // A node before 0.9.0 doesn't know ledger.bean: it answers 401, though the key is good.
  await page.route(BOOKS_ADDRESS, (route) => route.continue({ url: route.request().url().replace("ledger.bean", "no-such-file") }));
  await card.getByRole("button", { name: "Download" }).click();
  await expect(card.getByRole("alert")).toHaveText("This node can't export the books yet. It needs gl-node 0.9.0 or later.");
  await card.getByRole("button", { name: "Copy" }).click();
  await expect(card.getByRole("alert")).toHaveText("This node can't export the books yet. It needs gl-node 0.9.0 or later.");

  // The message goes once it works.
  await page.unroute(BOOKS_ADDRESS);
  const saving = page.waitForEvent("download");
  await card.getByRole("button", { name: "Download" }).click();
  await saving;
  await expect(card.getByRole("alert")).toHaveCount(0);
});

test("a browser that refuses the clipboard, or has none, says to download instead", async ({ page }) => {
  const card = await openCard(page, await grantKey(seededCompany("small"), "READ", "E2E Export clipboard"));
  await page.evaluate(() => {
    navigator.clipboard.write = () => Promise.reject(new DOMException("Write permission denied.", "NotAllowedError"));
  });
  await card.getByRole("button", { name: "Copy" }).click();
  await expect(card.getByRole("alert")).toHaveText("Your browser didn't allow copying. Download the file instead.");
  await expect(card.getByRole("button", { name: "Copy" })).toBeEnabled();

  await page.reload();
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true }));
  await card.getByRole("button", { name: "Copy" }).click();
  await expect(card.getByRole("alert")).toHaveText("Your browser didn't allow copying. Download the file instead.");
});

test("both buttons wait while one works, and leaving the page cancels it", async ({ page }) => {
  const card = await openCard(page, await grantKey(seededCompany("small"), "READ", "E2E Export leaving"));
  // Held: the node's answer never comes.
  await page.route(BOOKS_ADDRESS, () => undefined);
  const cancelled = page.waitForEvent("requestfailed", (request) => BOOKS_ADDRESS.test(request.url()));
  await card.getByRole("button", { name: "Download" }).click();
  await expect(card.getByRole("button", { name: "Downloading..." })).toBeDisabled();
  await expect(card.getByRole("button", { name: "Copy" })).toBeDisabled();
  // The buttons keep their size while one works.
  const width = async (name: string) => (await card.getByRole("button", { name }).boundingBox())?.width;
  expect([await width("Copy"), await width("Downloading...")]).toEqual([96, 128]);
  expect(await card.getByRole("button").evaluateAll((buttons) => buttons.every((button) => button.scrollWidth <= button.clientWidth))).toBe(true);
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Reports" }).click();
  await expect(page.getByRole("heading", { name: "Standard Reports" })).toBeVisible();
  expect((await cancelled).failure()?.errorText).toContain("ERR_ABORTED");
  await expect(page.getByText("Books downloaded")).toHaveCount(0);
});
