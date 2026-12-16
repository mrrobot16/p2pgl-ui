import { expect, type Locator, type Page } from "@playwright/test";

import { createCompanyOnNode, grantKey, seedCompanies, test, type TestCompany } from "@tests/e2e/companies";


// The Statement of Cash Flows (docs/parity/cash-flows.md), on a company of
// its own whose figures are worked by hand, and an account's section on it.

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

type TestPosting = { account: string; amount: { number: string; currency: string }; cost?: { number: string; currency: string } };
const usd = (account: string, number: string): TestPosting => ({ account, amount: { number, currency: "USD" } });

async function append(company: TestCompany, date: string, narration: string, postings: TestPosting[]): Promise<void> {
  await ask(company, "mutation($input: TransactionInput!) { appendTransaction(input: $input) { txid } }", { input: { date, narration, postings } });
}

const ACCOUNTS: readonly (readonly [name: string, type: string | null])[] = [
  ["Assets:Checking", "bank"],
  ["Assets:Receivable", "accounts-receivable"],
  ["Assets:Vehicles:Van", "fixed-asset"],
  ["Liabilities:Visa", "credit-card"],
  ["Liabilities:Loan", "long-term-liability"],
  ["Equity:Owner", "equity"],
  ["Income:Sales", null],
  ["Expenses:Office", null]
];

/**
 * December 2025: the owner puts in $1,500. January 2026: an $800 sale on
 * credit and $4,500 in cash sales. February: $300 of office costs on the
 * card, and a $2,000 van. March: a $1,000 loan.
 */
async function smallBusiness(): Promise<TestCompany> {
  const company = await createCompanyOnNode({ personName: "Ana Admin" });
  for (const [name, type] of ACCOUNTS) {
    await ask(company, 'mutation($name: String!, $metadata: [MetadataInput!]) { openAccount(name: $name, date: "2025-01-01", metadata: $metadata) }', { name, metadata: type ? [{ key: "ui-type", value: type }, ...(type === "long-term-liability" ? [{ key: "ui-detail-type", value: "Notes Payable" }] : [])] : [] });
  }
  await append(company, "2025-12-15", "Owner", [usd("Assets:Checking", "1500.00"), usd("Equity:Owner", "-1500.00")]);
  await append(company, "2026-01-10", "Invoice 12", [usd("Assets:Receivable", "800.00"), usd("Income:Sales", "-800.00")]);
  await append(company, "2026-01-20", "Cash sales", [usd("Assets:Checking", "4500.00"), usd("Income:Sales", "-4500.00")]);
  await append(company, "2026-02-05", "Paper", [usd("Expenses:Office", "300.00"), usd("Liabilities:Visa", "-300.00")]);
  await append(company, "2026-02-10", "Van", [usd("Assets:Vehicles:Van", "2000.00"), usd("Assets:Checking", "-2000.00")]);
  await append(company, "2026-03-01", "Loan", [usd("Assets:Checking", "1000.00"), usd("Liabilities:Loan", "-1000.00")]);
  return company;
}

const ADJUSTMENTS = "Adjustments to reconcile Net Income to net cash provided by operations";
const YEAR = "reportPeriod=custom&from=2026-01-01&to=2026-12-31";

/** The table's rows as text, a cell each. */
async function rows(table: Locator): Promise<string[][]> {
  const found = await table.getByRole("row").all();
  return Promise.all(found.map(async (row) => (await row.locator("th, td").allInnerTexts()).map((text) => text.trim())));
}

async function rowCells(table: Locator, label: string): Promise<string[]> {
  const row = table.getByRole("row").filter({ has: table.page().getByRole("cell", { name: label, exact: true }) });
  await expect(row).toHaveCount(1);
  return (await row.getByRole("cell").allInnerTexts()).map((text) => text.trim());
}

async function openCashFlows(page: Page, query: string): Promise<Locator> {
  await page.goto(`/app/reports/cash-flows?${query}`);
  const table = page.getByRole("table");
  await expect(table.getByRole("cell", { name: "Cash at end of period", exact: true })).toBeVisible();
  return table;
}

// In order, in one worker: one company for the file (a node has ports for 100). The last two tests change its books.
test.describe.configure({ mode: "default" });

let company: TestCompany;

test.beforeAll(async () => {
  company = await smallBusiness();
});

test("a year, in QuickBooks' layout, every figure as worked by hand", async ({ page }) => {
  await seedCompanies(page, [company]);
  const table = await openCashFlows(page, YEAR);
  expect(await rows(table)).toEqual([
    ["Account", "Total"],
    ["Operating Activities", ""],
    ["Net Income", "$5,000.00"],
    [ADJUSTMENTS, ""],
    ["Receivable", "-$800.00"],
    ["Visa", "$300.00"],
    [`Total for ${ADJUSTMENTS}`, "-$500.00"],
    ["Net cash provided by operating activities", "$4,500.00"],
    ["Investing Activities", ""],
    ["Vehicles", ""],
    ["Van", "-$2,000.00"],
    ["Total for Vehicles", "-$2,000.00"],
    ["Net cash provided by investing activities", "-$2,000.00"],
    ["Financing Activities", ""],
    ["Loan", "$1,000.00"],
    ["Net cash provided by financing activities", "$1,000.00"],
    ["Net cash increase for period", "$3,500.00"],
    ["Cash at beginning of period", "$1,500.00"],
    ["Cash at end of period", "$5,000.00"]
  ]);
  await expect(page.getByRole("note")).toHaveCount(0);

  // Collapsed, a section's total is on its heading.
  await page.getByRole("button", { name: "Collapse all" }).click();
  expect((await rows(table)).slice(1, 4)).toEqual([
    ["Operating Activities", "$4,500.00"],
    ["Investing Activities", "-$2,000.00"],
    ["Financing Activities", "$1,000.00"]
  ]);
});

test("all dates start from no cash; a period with nothing in it keeps its sections and its cash", async ({ page }) => {
  await seedCompanies(page, [company]);
  const table = await openCashFlows(page, "reportPeriod=all_dates");
  expect(await rowCells(table, "Net cash provided by financing activities")).toEqual(["Net cash provided by financing activities", "$2,500.00"]);
  expect((await rowCells(table, "Cash at beginning of period"))[1]).toMatch(/^\$?0\.00$/);
  expect(await rowCells(table, "Cash at end of period")).toEqual(["Cash at end of period", "$5,000.00"]);

  await openCashFlows(page, "reportPeriod=custom&from=2026-06-01&to=2026-06-30");
  await expect(table.getByRole("button", { name: "Investing Activities" })).toBeVisible();
  expect((await rowCells(table, "Net cash increase for period"))[1]).toMatch(/^\$?0\.00$/);
  expect(await rowCells(table, "Cash at beginning of period")).toEqual(["Cash at beginning of period", "$5,000.00"]);
});

test("months come from one request, each with its own cash at the beginning and end", async ({ page }) => {
  await seedCompanies(page, [company]);
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/ledgers/") && request.method() === "POST") requests.push(request.postData() ?? "");
  });
  const table = await openCashFlows(page, "reportPeriod=custom&from=2026-01-01&to=2026-03-31&displayColumnsBy=months");
  expect((await rows(table))[0]).toEqual(["Account", "Jan 2026", "Feb 2026", "Mar 2026", "Total"]);
  expect(await rowCells(table, "Cash at beginning of period")).toEqual(["Cash at beginning of period", "$1,500.00", "$6,000.00", "$4,000.00", "$1,500.00"]);
  expect(await rowCells(table, "Cash at end of period")).toEqual(["Cash at end of period", "$6,000.00", "$4,000.00", "$5,000.00", "$5,000.00"]);
  expect(requests).toHaveLength(1);
  expect((JSON.parse(requests[0]) as { variables: { periods: unknown[] } }).variables.periods).toHaveLength(4);

  // Net Income opens the Profit and Loss for its column's days.
  await table.getByRole("link", { name: "$5,300.00: Profit and Loss, Jan 2026" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Profit and Loss" })).toBeVisible();
  await expect(page).toHaveURL(/profit-loss\?reportPeriod=custom&from=2026-01-01&to=2026-01-31$/);
  await expect.poll(() => rowCells(page.getByRole("table"), "Net Income")).toEqual(["Net Income", "$5,300.00"]);
});

test("a comparison has its change columns, on the cash at the beginning and end too", async ({ page }) => {
  await seedCompanies(page, [company]);
  const table = await openCashFlows(page, `${YEAR}&compareTo=previous_year`);
  expect((await rows(table))[0]).toEqual(["Account", "January 1-December 31, 2026", "Previous Year", "Change ($)", "Change (%)"]);
  expect(await rowCells(table, "Net cash increase for period")).toEqual(["Net cash increase for period", "$3,500.00", "$1,500.00", "$2,000.00", "133.3%"]);
  expect((await rowCells(table, "Cash at end of period")).slice(1)).toEqual(["$5,000.00", "$1,500.00", "$3,500.00", "233.3%"]);
  // Only gl-node's two columns lead anywhere, and 2025 had no income.
  await expect(table.getByRole("link")).toHaveCount(1);
});

test("a figure opens its entries in the report's sign, matching its total", async ({ page }) => {
  await seedCompanies(page, [company]);
  const table = await openCashFlows(page, YEAR);
  await table.getByRole("button", { name: "-$800.00: entries for Receivable" }).click();
  await expect(page.getByRole("button", { name: "Back to Summary" })).toBeFocused();
  const receivable = page.getByRole("region", { name: "Assets › Receivable" });
  await expect(receivable.getByRole("row").filter({ hasText: "Invoice 12" }).getByRole("cell").last()).toHaveText("-$800.00");
  await expect(receivable.getByRole("row").last().getByRole("cell").last()).toHaveText("-$800.00");
  await expect(page.getByRole("region", { name: "Liabilities › Visa" }).getByRole("row").filter({ hasText: "Paper" }).getByRole("cell").last()).toHaveText("$300.00");
  await page.getByRole("button", { name: "Back to Summary" }).click();

  await table.getByRole("button", { name: "-$2,000.00: entries for Van" }).click();
  await expect(page.getByText("Net cash provided by investing activities")).toBeVisible();
});

test("From after To says so and asks nothing; a good date brings the report back, and the tabs keep the period", async ({ page }) => {
  await seedCompanies(page, [company]);
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.postData()?.includes("cashFlowStatements")) requests.push(request.url());
  });
  await page.goto("/app/reports/cash-flows?reportPeriod=custom&from=2026-12-31&to=2026-01-31");
  await expect(page.getByText("From is after To. Choose an earlier From date.")).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
  expect(requests).toEqual([]);

  await page.getByLabel("From", { exact: true }).fill("2026-01-01");
  await expect.poll(() => rowCells(page.getByRole("table"), "Cash at end of period")).toEqual(["Cash at end of period", "$6,000.00"]);
  await expect(page.getByText("From is after To.")).toHaveCount(0);
  await page.getByLabel("From", { exact: true }).fill("2026-12-31");
  await expect(page.getByText("From is after To. Choose an earlier From date.")).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
  await page.getByLabel("From", { exact: true }).fill("2026-01-01");

  const tabs = page.getByRole("navigation", { name: "Reports" });
  await expect(tabs.getByRole("link")).toHaveText(["Profit and Loss", "Balance Sheet", "Statement of Cash Flows", "Trial Balance", "P&L Detail", "By Payee", "By Project"]);
  await expect(tabs.getByRole("link", { name: "Balance Sheet" })).toHaveAttribute("href", "/app/reports/balance-sheet?reportPeriod=custom&from=2026-01-01&to=2026-01-31");
});

test("an account moves to another section from its panel, and back with Automatic; a subaccount starts with its parent's choice", async ({ page }) => {
  const storedSection = async (name: string) => {
    const data = await ask(company, "{ accounts { name metadata { key value } } }");
    const accounts = data.accounts as { name: string; metadata: { key: string; value: string }[] }[];
    return accounts.find((account) => account.name === name)?.metadata.find((entry) => entry.key === "ui-cash-flow")?.value ?? null;
  };
  await seedCompanies(page, [await grantKey(company, "WRITE", "Wes Writer")]);
  const edit = async (label: string) => {
    await page.goto("/app/chart-of-accounts");
    await page.getByRole("button", { name: `Actions, ${label}` }).click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    return page.getByRole("dialog", { name: "Edit account" });
  };
  const choose = async (panel: Locator, option: string) => {
    await panel.getByLabel("Cash flow section").click();
    await panel.getByRole("option", { name: option, exact: true }).click();
  };

  const panel = await edit("Loan");
  const section = panel.getByLabel("Cash flow section");
  await expect(section).toHaveValue("Automatic (Financing)");
  await expect(panel.getByText("Where this account shows on the Statement of Cash Flows.")).toBeVisible();
  // Automatic follows the type.
  await panel.getByLabel("Account type*", { exact: true }).click();
  await panel.getByRole("option", { name: "Accounts payable (A/P)", exact: true }).click();
  await expect(section).toHaveValue("Automatic (Operating)");
  await panel.getByRole("button", { name: "Cancel" }).click();

  await choose(await edit("Loan"), "Operating");
  await panel.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Changes saved")).toBeVisible();
  expect(await storedSection("Liabilities:Loan")).toBe("operating");
  const table = await openCashFlows(page, YEAR);
  expect(await rowCells(table, "Net cash provided by operating activities")).toEqual(["Net cash provided by operating activities", "$5,500.00"]);
  expect((await rowCells(table, "Net cash provided by financing activities"))[1]).toMatch(/^\$?0\.00$/);

  await page.goto("/app/chart-of-accounts");
  await page.getByRole("button", { name: "Actions, Loan" }).click();
  await page.getByRole("menuitem", { name: "Create subaccount" }).click();
  const created = page.getByRole("dialog", { name: "New account" });
  await expect(created.getByLabel("Cash flow section")).toHaveValue("Operating");
  await created.getByLabel("Account name*").fill("Interest");
  await created.getByRole("button", { name: "Save" }).click();
  await expect(created).toHaveCount(0);
  expect(await storedSection("Liabilities:Loan:Interest")).toBe("operating");

  await choose(await edit("Loan"), "Automatic (Financing)");
  await panel.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Changes saved")).toBeVisible();
  expect(await storedSection("Liabilities:Loan")).toBeNull();
  await openCashFlows(page, YEAR);
  expect(await rowCells(table, "Net cash provided by financing activities")).toEqual(["Net cash provided by financing activities", "$1,000.00"]);

  // An expense account has no section.
  const office = await edit("Office");
  await expect(office.getByLabel("Description")).toBeVisible();
  await expect(office.getByLabel("Cash flow section")).toHaveCount(0);
});

test("books whose sections don't add up to the change in cash say so", async ({ page }) => {
  await ask(company, 'mutation { openAccount(name: "Assets:Shares", date: "2025-01-01", metadata: [{ key: "ui-type", value: "other-asset" }]) }');
  await append(company, "2027-01-15", "Shares", [{ account: "Assets:Shares", amount: { number: "10", currency: "ACME" }, cost: { number: "100.00", currency: "USD" } }, usd("Assets:Checking", "-1000.00")]);
  await seedCompanies(page, [company]);
  await openCashFlows(page, "reportPeriod=custom&from=2027-01-01&to=2027-12-31");
  await expect(page.getByRole("note")).toHaveText("The three sections don't add up to the change in cash. This happens with currency conversions, or with holdings booked at a cost or price.");
  // The year before the purchase adds up.
  await openCashFlows(page, YEAR);
  await expect(page.getByRole("note")).toHaveCount(0);
});
