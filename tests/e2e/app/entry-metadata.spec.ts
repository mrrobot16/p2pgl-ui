import { randomUUID } from "node:crypto";
import { expect, type Locator, type Page } from "@playwright/test";

import { createCompanyOnNode, seedCompanies, test, type TestCompany } from "@tests/e2e/companies";


// Entry metadata (docs/parity/entry-metadata.md): an entry's number shows
// in the Transactions list, its dialog and filter, the register and the
// report drill-down; a save whose answer is lost, saved again, is one entry.

async function ask(company: TestCompany, query: string, variables: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  const response = await fetch(`${company.nodeUrl}/ledgers/${company.ledgerName}/graphql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": company.key },
    body: JSON.stringify({ query, variables })
  });
  const body = (await response.json()) as { data?: Record<string, unknown>; errors?: unknown[] };
  if (body.errors) throw new Error(`gl-node refused: ${JSON.stringify(body.errors)}`);
  return body.data ?? {};
}

const usd = (number: string) => ({ number, currency: "USD" });

async function companyWithAccounts(): Promise<TestCompany> {
  const company = await createCompanyOnNode({ role: "WRITE" });
  for (const name of ["Assets:Bank:Checking", "Expenses:Office:Supplies"]) {
    await ask(company, 'mutation($name: String!) { openAccount(name: $name, date: "2026-01-01", currencies: ["USD"]) }', { name });
  }
  return company;
}

async function append(company: TestCompany, date: string, narration: string, amount: string, reference: string | null): Promise<void> {
  const metadata = [{ key: "ui-id", value: randomUUID() }, { key: "ui-type", value: "journal" }, ...(reference ? [{ key: "ui-ref", value: reference }] : [])];
  await ask(company, "mutation($input: TransactionInput!) { appendTransaction(input: $input) { txid } }", {
    input: { date, payee: "Shop", narration, metadata, postings: [{ account: "Expenses:Office:Supplies", amount: usd(amount) }, { account: "Assets:Bank:Checking", amount: usd(`-${amount}`) }] }
  });
}

async function rowTexts(table: Locator): Promise<string[][]> {
  return Promise.all((await table.locator("tbody tr").all()).map(async (row) => (await row.getByRole("cell").allInnerTexts()).map((text) => text.trim().replaceAll("\n", " "))));
}

async function waitForRows(page: Page): Promise<Locator> {
  const table = page.getByRole("table");
  await expect(table.locator("tbody tr").first().getByRole("button")).toBeVisible();
  return table;
}

test("an entry's number: the list's No., its dialog and the filter; the register's Ref No.; the drill-down's Ref #", async ({ page }) => {
  const company = await companyWithAccounts();
  await append(company, "2026-02-04", "Paper", "40.25", "JE-1007");
  await append(company, "2026-02-05", "Pens", "3.00", null);
  await seedCompanies(page, [company]);

  await page.goto("/app/transactions?reportPeriod=all_dates");
  let table = await waitForRows(page);
  // Each row starts with the checkbox's cell (docs/parity/editing.md, part 4).
  await expect.poll(async () => (await rowTexts(table)).map((row) => row.slice(0, 5))).toEqual([
    ["", "02/05/2026", "", "Shop", "Pens"],
    ["", "02/04/2026", "JE-1007", "Shop", "Paper"]
  ]);
  await page.getByLabel("Filter by number, payee, description or account").fill("je-1007");
  await expect(table.locator("tbody tr")).toHaveCount(1);
  await table.getByRole("button", { name: "02/04/2026: open this transaction" }).click();
  const dialog = page.getByRole("dialog", { name: "Transaction" });
  await expect(dialog.locator("dl")).toContainText("No.JE-1007");
  await page.keyboard.press("Escape");

  await page.goto("/app/register?account=Assets%3ABank%3AChecking");
  table = page.getByRole("table");
  // Read until the rows are there: before the table draws, no loading row shows either.
  await expect.poll(async () => (await rowTexts(table)).map((row) => row.slice(0, 4))).toEqual([
    ["", "02/05/2026", "Journal entry", "Shop Expenses › Office › Supplies"],
    ["", "02/04/2026", "JE-1007 Journal entry", "Shop Expenses › Office › Supplies"]
  ]);

  await page.goto("/app/reports/profit-loss?reportPeriod=all_dates");
  await page.getByRole("table").getByRole("button", { name: "$43.25: entries for Supplies" }).click();
  const block = page.getByRole("region", { name: "Expenses › Office › Supplies", exact: true });
  await expect.poll(() => rowTexts(block)).toEqual([
    ["02/05/2026", "Pens", "—", "$3.00"],
    ["02/04/2026", "Paper", "JE-1007", "$40.25"]
  ]);
});

test("a save whose answer is lost, saved again unchanged, is one entry: Journal entry saved", async ({ page }) => {
  const company = await companyWithAccounts();
  await seedCompanies(page, [company]);
  // The first appendTransaction reaches gl-node, which writes the entry; its answer never reaches the page.
  let appends = 0;
  await page.route("**/ledgers/*/graphql", async (route) => {
    if (!(route.request().postData() ?? "").includes("appendTransaction")) return route.continue();
    appends += 1;
    if (appends > 1) return route.continue();
    await route.fetch();
    return route.abort("connectionreset");
  });

  await page.goto("/app/journal");
  await expect(page.getByLabel("Currency", { exact: true })).toHaveValue("USD");
  await page.getByLabel("Journal date").fill("2026-02-04");
  await page.getByLabel("Journal no.").fill("7");
  for (const [line, account, column, amount] of [
    [1, "Expenses:Office:Supplies", "debit", "40.25"],
    [2, "Assets:Bank:Checking", "credit", "40.25"]
  ] as const) {
    const field = page.getByLabel(`Line ${line} account`);
    await field.click();
    await field.fill(account.split(":").at(-1) ?? account);
    await page.getByRole("listbox").getByRole("option", { name: account.split(":").join(" › ") }).click();
    await page.getByLabel(`Line ${line} ${column}`).fill(amount);
  }
  await page.getByLabel("Memo").fill("Paper");
  await page.getByRole("button", { name: "Save and new" }).click();
  await expect(page.getByRole("dialog", { name: "Journal Entry #7" }).getByRole("alert")).toBeVisible();
  await expect(page.getByLabel("Memo")).toHaveValue("Paper");

  await page.getByRole("button", { name: "Save and new" }).click();
  await expect(page.getByText("It had reached the books before the connection dropped; it's there once.")).toBeVisible();
  await expect(page.getByText("Journal entry saved")).toBeVisible();
  await expect(page.getByLabel("Journal no.")).toHaveValue("8");
  expect(appends).toBe(2);
  const data = await ask(company, "{ journal(limit: 10) { narration metadata { key value } } }");
  const written = data.journal as { narration: string; metadata: { key: string; value: string }[] }[];
  expect(written.map((entry) => entry.narration)).toEqual(["Paper"]);
  expect(written[0].metadata.find((entry) => entry.key === "ui-ref")?.value).toBe("7");
});
