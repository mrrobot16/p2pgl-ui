import { expect, type Locator, type Page } from "@playwright/test";

import { askBank } from "@tests/e2e/bank-companies";
import { createCompanyOnNode, grantKey, seedCompanies, test, type TestCompany } from "@tests/e2e/companies";

// *Batch edit* on the chart of accounts (docs/parity/chart-of-accounts.md,
// *Batch edit*): one company for the file. Every account row shown gets
// its name in a box; Save checks them all, then renames by `ui-name`.

test.describe.configure({ mode: "default" });

let company: TestCompany;

async function open(name: string, type: string, detailType: string, typed: string | null = null): Promise<void> {
  const metadata = [
    { key: "ui-type", value: type },
    { key: "ui-detail-type", value: detailType },
    ...(typed === null ? [] : [{ key: "ui-name", value: typed }])
  ];
  await askBank(company, 'mutation($name: String!, $metadata: [MetadataInput!]) { openAccount(name: $name, date: "2026-01-01", currencies: ["USD"], metadata: $metadata) }', { name, metadata });
}

async function nodeNames(): Promise<Record<string, string | undefined>> {
  const data = await askBank(company, "{ accounts { name metadata { key value } } }");
  const accounts = data.accounts as { name: string; metadata: { key: string; value: string }[] }[];
  return Object.fromEntries(accounts.map((account) => [account.name, account.metadata.find((entry) => entry.key === "ui-name")?.value]));
}

test.beforeAll(async () => {
  company = await createCompanyOnNode({ role: "WRITE" });
  await open("Assets:Bank:Checking", "bank", "Checking");
  await open("Expenses:Office", "expenses", "Office/General Administrative Expenses", "Office");
  await open("Expenses:Office:Rent", "expenses", "Rent or Lease of Buildings");
  await open("Expenses:Office:Supplies", "expenses", "Supplies & Materials");
  await open("Expenses:Travel", "expenses", "Travel");
  await askBank(company, "mutation($input: TransactionInput!) { appendTransaction(input: $input) { txid } }", {
    input: {
      date: "2026-02-01",
      payee: "Landlord",
      narration: "February rent",
      postings: [
        { account: "Expenses:Office:Rent", amount: { number: "900.00", currency: "USD" } },
        { account: "Assets:Bank:Checking", amount: { number: "-900.00", currency: "USD" } }
      ]
    }
  });
});

async function openChart(page: Page, key: TestCompany = company): Promise<Locator> {
  await seedCompanies(page, [key]);
  await page.goto("/app/chart-of-accounts");
  const table = page.getByRole("table");
  await expect(table.getByText("Loading…")).toHaveCount(0);
  await expect(table.getByRole("row")).not.toHaveCount(1);
  return table;
}

function box(page: Page, label: string): Locator {
  return page.getByLabel(`Name, ${label}`, { exact: true });
}

async function startBatch(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Batch edit" }).click();
  await expect(box(page, "Checking")).toBeVisible();
}

test("a read key has no Batch edit", async ({ page }) => {
  await openChart(page, await grantKey(company, "READ", "Rae Reader"));
  await expect(page.getByRole("button", { name: "Batch edit" })).toHaveCount(0);
});

test("on, every account row has its name in a box, headings none; New account, Jump to Last, menus and links hide; Cancel drops what's typed", async ({ page }) => {
  const table = await openChart(page);
  await startBatch(page);
  await expect(page.getByRole("button", { name: "Batch edit" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "New account" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Jump to Last" })).toHaveCount(0);
  await expect(table.getByRole("button", { name: /^Actions, / })).toHaveCount(0);
  await expect(table.getByRole("link")).toHaveCount(0);
  await expect(box(page, "Office")).toHaveValue("Office");
  await expect(box(page, "Rent")).toHaveValue("Rent");
  await expect(box(page, "Checking")).toHaveValue("Checking");
  // Bank is only a heading: no account, no box.
  await expect(box(page, "Bank")).toHaveCount(0);

  await box(page, "Travel").fill("Trips");
  // A filter hides the row; what's typed in it is kept.
  await page.getByLabel("Filter by name").fill("office");
  await expect(box(page, "Travel")).toHaveCount(0);
  await page.getByLabel("Filter by name").fill("");
  await expect(box(page, "Travel")).toHaveValue("Trips");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(box(page, "Travel")).toHaveCount(0);
  await expect(page.getByTitle("Expenses:Travel", { exact: true })).toHaveText("Travel");

  // Escape in a box is Cancel too.
  await startBatch(page);
  await box(page, "Travel").fill("Trips");
  await box(page, "Travel").press("Escape");
  await expect(box(page, "Checking")).toHaveCount(0);
  expect((await nodeNames())["Expenses:Travel"]).toBeUndefined();
});

test("Save's refusals: each under its box, and nothing is sent while one stands", async ({ page }) => {
  await openChart(page);
  await startBatch(page);
  await box(page, "Supplies").fill("");
  await box(page, "Travel").fill("Fares: trips");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Enter the account's name.")).toBeVisible();
  await expect(page.getByText("An account's name can't contain a colon.")).toBeVisible();

  // Two typed alike under one parent are both refused; the account renamed away frees its name.
  await box(page, "Supplies").fill("Lease");
  await box(page, "Rent").fill("lease");
  await box(page, "Travel").fill("Fares");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("There's already an account named Lease under Office.", { exact: true })).toBeVisible();
  await expect(page.getByText("There's already an account named lease under Office.", { exact: true })).toBeVisible();
  await expect(page.getByText(/^Updated /)).toHaveCount(0);
  expect(await nodeNames()).toMatchObject({ "Expenses:Office:Rent": undefined, "Expenses:Office:Supplies": undefined, "Expenses:Travel": undefined });
  await page.getByRole("button", { name: "Cancel" }).click();
});

test("with names typed, a link asks Discard your changes?; Keep editing stays, Discard goes", async ({ page }) => {
  await openChart(page);
  await startBatch(page);
  await box(page, "Travel").fill("Trips");
  const reports = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Reports" });
  await reports.click();
  const question = page.getByRole("dialog", { name: "Discard your changes?" });
  await expect(question).toContainText("The names you typed won't be kept.");
  await question.getByRole("button", { name: "Keep editing" }).click();
  await expect(page).toHaveURL(/\/app\/chart-of-accounts/);
  await expect(box(page, "Travel")).toHaveValue("Trips");
  await reports.click();
  await page.getByRole("dialog", { name: "Discard your changes?" }).getByRole("button", { name: "Discard" }).click();
  await expect(page).toHaveURL(/\/app\/reports/);
  expect((await nodeNames())["Expenses:Travel"]).toBeUndefined();
});

test("two renames saved with Enter: Updated 2 accounts, ui-name only, and the register and a picker show them", async ({ page }) => {
  await openChart(page);
  await startBatch(page);
  // Typed back to the name shown: no change, nothing sent.
  await box(page, "Office").fill(" Office ");
  await box(page, "Rent").fill("Office Lease");
  await box(page, "Travel").fill("Trips & Fares");
  await box(page, "Travel").press("Enter");
  await expect(page.getByText("Updated 2 accounts")).toBeVisible();
  await expect(box(page, "Travel")).toHaveCount(0);
  await expect(page.getByTitle("Expenses:Travel", { exact: true })).toHaveText("Trips & Fares");
  expect(await nodeNames()).toMatchObject({ "Expenses:Office": "Office", "Expenses:Office:Rent": "Office Lease", "Expenses:Travel": "Trips & Fares" });

  await page.goto(`/app/register?account=${encodeURIComponent("Assets:Bank:Checking")}`);
  await expect(page.getByRole("table").getByText("Expenses › Office › Office Lease", { exact: true })).toBeVisible();
  await page.goto("/app/journal");
  const field = page.getByLabel("Line 1 account");
  await field.click();
  await field.fill("trips");
  await expect(page.getByRole("listbox").getByRole("option", { name: "Expenses › Trips & Fares" })).toBeVisible();
});

test("nothing changed: Save closes Batch edit with no toast", async ({ page }) => {
  await openChart(page);
  await startBatch(page);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(box(page, "Checking")).toHaveCount(0);
  await expect(page.getByText(/^Updated /)).toHaveCount(0);
});
