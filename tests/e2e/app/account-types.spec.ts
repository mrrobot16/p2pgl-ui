import { expect, test, type Locator, type Page } from "@playwright/test";

import { askBank } from "@tests/e2e/bank-companies";
import { createCompanyOnNode, grantKey, seedCompanies, type TestCompany } from "@tests/e2e/companies";

// The chart of accounts by type (docs/parity/chart-of-accounts.md, step
// 29): the order, the tags and Set type, sorting, the type filter, the
// rule that a subaccount has its parent's type. One company for the list
// and one for the tests that change types (a test node has room for 100);
// the banks' balances are checked in home.spec.ts, on its bank company.

test.describe.configure({ mode: "default" });

const TYPE = "ui-type";
const DETAIL_TYPE = "ui-detail-type";

async function openAccount(company: TestCompany, name: string, type?: string, detailType?: string, currency = "USD"): Promise<void> {
  const metadata = [...(type ? [{ key: TYPE, value: type }] : []), ...(detailType ? [{ key: DETAIL_TYPE, value: detailType }] : [])];
  await askBank(company, 'mutation($name: String!, $currencies: [String!], $metadata: [MetadataInput!]) { openAccount(name: $name, date: "2026-01-01", currencies: $currencies, metadata: $metadata) }', { name, currencies: [currency], metadata });
}

/** Each account's own type and detail type, as gl-node has them. */
async function storedTypes(company: TestCompany): Promise<Record<string, string>> {
  const { accounts } = (await askBank(company, "{ accounts { name metadata { key value } } }")) as { accounts: { name: string; metadata: { key: string; value: string }[] }[] };
  const value = (metadata: { key: string; value: string }[], key: string) => metadata.find((entry) => entry.key === key)?.value ?? "none";
  return Object.fromEntries(accounts.map((account) => [account.name, `${value(account.metadata, TYPE)}, ${value(account.metadata, DETAIL_TYPE)}`]));
}

async function openChart(page: Page, company: TestCompany): Promise<Locator> {
  await seedCompanies(page, [company]);
  await page.goto("/app/chart-of-accounts");
  const table = page.getByRole("table");
  await expect(table.getByRole("link").first()).toBeVisible();
  return table;
}

/** The first column, top to bottom, waited for. */
async function expectNames(table: Locator, names: string[]): Promise<void> {
  await expect.poll(async () => (await table.locator("tbody tr td:first-child").allInnerTexts()).map((name) => name.trim())).toEqual(names);
}

/** A row's cells, by the text in its first; the nth when a parent is listed twice. */
async function cells(table: Locator, label: string, index = 0): Promise<string[]> {
  const row = table.locator("tbody tr").filter({ has: table.page().locator("td:first-child", { hasText: new RegExp(`^${label}$`) }) });
  return (await row.nth(index).getByRole("cell").allInnerTexts()).map((text) => text.trim().replace(/\s+/g, " "));
}

async function edit(page: Page, label: string): Promise<Locator> {
  await page.getByRole("button", { name: `Actions, ${label}`, exact: true }).click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  return page.getByRole("dialog", { name: "Edit account" });
}

async function choose(panel: Locator, label: string, option: string): Promise<void> {
  await panel.getByLabel(label, { exact: true }).click();
  await panel.getByRole("option", { name: option, exact: true }).click();
}

const TYPE_ORDER = ["Main", "Checking", "Van", "Main", "Deposit", "Loose", "Card", "Sales", "Stock", "Wages", "Grants"];

test.describe("the list", () => {
  let company: TestCompany;

  test.beforeAll(async () => {
    company = await createCompanyOnNode();
    await openAccount(company, "Expenses:Wages", "expenses", "Payroll Wage Expenses");
    await openAccount(company, "Expenses:Stock", "cost-of-goods-sold", "Supplies & Materials - COGS");
    await openAccount(company, "Income:Grants", "other-income", "Other Miscellaneous Income");
    await openAccount(company, "Income:Sales", "income", "Sales of Product Income");
    await openAccount(company, "Liabilities:Card", "credit-card", "Credit Card");
    await openAccount(company, "Assets:Loose");
    await openAccount(company, "Assets:Van", "fixed-asset", "Vehicles", "EUR");
    await openAccount(company, "Assets:Main", "bank", "Checking");
    await openAccount(company, "Assets:Main:Checking");
    await openAccount(company, "Assets:Main:Deposit", "other-asset", "Security Deposits");
    const post = (debit: string, credit: string, number: string) =>
      askBank(company, "mutation($input: TransactionInput!) { appendTransaction(input: $input) { txid } }", {
        input: { date: "2026-01-02", narration: `${debit} from ${credit}`, postings: [{ account: debit, amount: { number, currency: "USD" } }, { account: credit, amount: { number: `-${number}`, currency: "USD" } }] }
      });
    await post("Assets:Main:Checking", "Income:Sales", "900.00");
    await post("Assets:Main", "Income:Sales", "50.00");
    await post("Assets:Main:Deposit", "Liabilities:Card", "200.00");
  });

  test("in type order, with tags; a subaccount of another type apart, under its parent's name as a heading", async ({ page }) => {
    const table = await openChart(page, company);
    await expectNames(table, TYPE_ORDER);
    expect((await cells(table, "Main")).slice(0, 5)).toEqual(["Main", "Bank BAL", "Checking", "USD", "$950.00"]);
    expect((await cells(table, "Checking")).slice(0, 5)).toEqual(["Checking", "Set type BAL", "", "USD", "$900.00"]);
    expect(await cells(table, "Main", 1)).toEqual(["Main", "", "", "", "$200.00", "", ""]);
    expect((await cells(table, "Wages")).slice(0, 3)).toEqual(["Wages", "Expenses P&L", "Payroll Wage Expenses"]);
    // Each is closed apart.
    await table.getByRole("button", { name: "Collapse Main" }).nth(1).click();
    await expectNames(table, TYPE_ORDER.filter((name) => name !== "Deposit"));
  });

  test("a heading sorts up, down, then back to type order; the sort and the filter come back as left", async ({ page }) => {
    const table = await openChart(page, company);
    const heading = table.getByRole("columnheader", { name: "Balance", exact: false }).first();
    const balance = heading.getByRole("button", { name: "Balance" });
    await expect(heading).not.toHaveAttribute("aria-sort");
    await balance.click();
    await expect(heading).toHaveAttribute("aria-sort", "ascending");
    // Euros before dollars; income and expenses show no balance, so they're last.
    await expectNames(table, ["Van", "Loose", "Main", "Deposit", "Card", "Main", "Checking", "Sales", "Stock", "Wages", "Grants"]);
    await balance.click();
    await expect(heading).toHaveAttribute("aria-sort", "descending");
    await expectNames(table, ["Main", "Checking", "Main", "Deposit", "Card", "Loose", "Van", "Sales", "Stock", "Wages", "Grants"]);

    await page.getByLabel("Filter by account type").selectOption({ label: "Balance sheet accounts" });
    const left = ["Main", "Checking", "Main", "Deposit", "Card", "Loose", "Van"];
    await expectNames(table, left);
    await table.getByRole("link", { name: "View register, Card" }).click();
    await expect(page).toHaveURL(/\/app\/register/);
    await page.getByRole("button", { name: "Show sub menu" }).click();
    await page.getByRole("link", { name: "Chart of Accounts", exact: true }).click();
    await expect(page).toHaveURL(/\/app\/chart-of-accounts\?type=balance-sheet&sort=balance-down$/);
    await expectNames(table, left);

    await page.getByLabel("Filter by account type").selectOption({ label: "All" });
    await balance.click();
    await expect(heading).not.toHaveAttribute("aria-sort");
    await expectNames(table, TYPE_ORDER);
    await expect(page).toHaveURL(/\/app\/chart-of-accounts$/);
  });

  test("the type filter's groups and types", async ({ page }) => {
    const table = await openChart(page, company);
    const filter = page.getByLabel("Filter by account type");
    for (const [label, names] of [
      ["Profit and loss accounts", ["Sales", "Stock", "Wages", "Grants"]],
      ["Current Assets", ["Main", "Checking"]],
      ["Current Liabilities", ["Card"]],
      ["Payroll Expenses", ["Wages"]],
      // Checking goes by Main's type but has none of its own.
      ["No type", ["Main", "Checking", "Loose"]],
      ["Bank", ["Main", "Checking"]],
      ["Other Assets", ["Main", "Deposit"]]
    ] as const) {
      await filter.selectOption({ label });
      await expectNames(table, [...names]);
    }
  });

  test("New account offers the parents of the type chosen, and those with no type", async ({ page }) => {
    await openChart(page, company);
    await page.getByRole("button", { name: "New account" }).click();
    const panel = page.getByRole("dialog", { name: "New account" });
    await choose(panel, "Account type*", "Bank");
    await panel.getByLabel("Make this a subaccount").check();
    const parent = panel.getByLabel("Parent account");
    await parent.click();
    expect(await panel.getByRole("option", { name: /^Assets › / }).allInnerTexts()).toEqual(["Assets › Loose", "Assets › Main", "Assets › Main › Checking"]);
    await panel.getByRole("option", { name: "Assets › Main", exact: true }).click();
    // Another type: Main no longer fits.
    await choose(panel, "Account type*", "Other Assets");
    await expect(parent).toHaveValue("");
    await parent.click();
    expect(await panel.getByRole("option", { name: /^Assets › / }).allInnerTexts()).toEqual(["Assets › Loose", "Assets › Main › Deposit"]);
  });

  test("a read key sees the tags and can sort, but has no Set type", async ({ page }) => {
    const table = await openChart(page, await grantKey(company, "READ", "Rae Reader"));
    expect((await cells(table, "Loose"))[1]).toBe("BAL");
    await expect(table.getByRole("button", { name: /^Set type/ })).toHaveCount(0);
    await table.getByRole("button", { name: "Name", exact: true }).click();
    await expectNames(table, ["Card", "Grants", "Loose", "Main", "Checking", "Main", "Deposit", "Sales", "Stock", "Van", "Wages"]);
  });
});

test.describe("a subaccount has its parent's type", () => {
  let company: TestCompany;

  test.beforeAll(async () => {
    company = await createCompanyOnNode();
  });

  test("a subaccount is offered its parent's type only; one that differs keeps its own until it's changed", async ({ page }) => {
    await openAccount(company, "Assets:Main", "bank", "Savings");
    await openAccount(company, "Assets:Main:Deposit", "other-asset", "Security Deposits");
    await openAccount(company, "Assets:Main:Petty");
    const table = await openChart(page, company);

    // Saved with its type left alone.
    const panel = await edit(page, "Deposit");
    await expect(panel.getByText("A subaccount has its parent's type.")).toBeVisible();
    await expect(panel.getByLabel("Account type*", { exact: true })).toHaveValue("Other Assets");
    await panel.getByLabel("Description").fill("The lease");
    await panel.getByRole("button", { name: "Save changes" }).click();
    await expect(panel).toHaveCount(0);
    expect((await storedTypes(company))["Assets:Main:Deposit"]).toBe("other-asset, Security Deposits");

    // Changed: only Bank, and then its old type is gone.
    await edit(page, "Deposit");
    await choose(panel, "Account type*", "Bank");
    await panel.getByLabel("Account type*", { exact: true }).click();
    await expect(panel.getByRole("listbox").getByRole("option")).toHaveText([/^Bank/]);
    await page.keyboard.press("Escape");
    await panel.getByRole("button", { name: "Save changes" }).click();
    await expect(panel).toHaveCount(0);
    await expectNames(table, ["Main", "Deposit", "Petty"]);

    // One with no type starts on its parent's.
    await table.getByRole("button", { name: "Set type, Petty" }).click();
    await expect(panel.getByLabel("Account type*", { exact: true })).toHaveValue("Bank");
    await expect(panel.getByLabel("Detail type*", { exact: true })).toHaveValue("Savings");
    await choose(panel, "Detail type*", "Cash on hand");
    await panel.getByRole("button", { name: "Save changes" }).click();
    await expect(panel).toHaveCount(0);
    expect(await storedTypes(company)).toMatchObject({ "Assets:Main:Deposit": "bank, Cash on hand", "Assets:Main:Petty": "bank, Cash on hand" });
  });

  test("a parent's new type reaches its subaccounts once confirmed, the parent last; Cancel saves nothing", async ({ page }) => {
    await openAccount(company, "Assets:Till", "bank", "Checking");
    await openAccount(company, "Assets:Till:Deposit", "bank", "Savings");
    await openAccount(company, "Assets:Till:Old", "bank", "Checking");
    await openAccount(company, "Assets:Till:Plain");
    await askBank(company, 'mutation { closeAccount(name: "Assets:Till:Old", date: "2026-02-01") }');
    const before = await storedTypes(company);
    await openChart(page, company);

    const panel = await edit(page, "Till");
    await choose(panel, "Account type*", "Other Current Assets");
    await choose(panel, "Detail type*", "Undeposited Funds");
    const question = page.getByRole("dialog", { name: "Change 2 subaccounts too?" });
    await panel.getByRole("button", { name: "Save changes" }).click();
    await expect(question).toContainText("They'll be Other Current Assets, like Assets:Till.");
    await question.getByRole("button", { name: "Cancel" }).click();
    await expect(question).toHaveCount(0);
    await expect(panel).toBeVisible();
    expect(await storedTypes(company)).toEqual(before);

    // The second save fails: the panel says how far it got, and saving again finishes it.
    let updates = 0;
    await page.route("**/graphql", async (route) => {
      if (route.request().postData()?.includes("updateAccount") && (updates += 1) === 2) await route.abort();
      else await route.continue();
    });
    await panel.getByRole("button", { name: "Save changes" }).click();
    await question.getByRole("button", { name: "Change them" }).click();
    await expect(panel.getByRole("alert")).toContainText("1 of 2 subaccounts changed, and Till wasn't.");
    expect(await storedTypes(company)).toMatchObject({ "Assets:Till": "bank, Checking", "Assets:Till:Old": "bank, Checking" });
    await panel.getByRole("button", { name: "Save changes" }).click();
    await page.getByRole("dialog", { name: "Change 1 subaccount too?" }).getByRole("button", { name: "Change it" }).click();
    await expect(page.getByText("Changes saved")).toBeVisible();

    const changed = "other-current-asset, Undeposited Funds";
    expect(await storedTypes(company)).toMatchObject({ "Assets:Till": changed, "Assets:Till:Deposit": changed, "Assets:Till:Old": changed, "Assets:Till:Plain": "none, none" });
  });
});
