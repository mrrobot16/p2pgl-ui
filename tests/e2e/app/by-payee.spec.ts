import { expect, type Locator, type Page } from "@playwright/test";

import { createCompanyOnNode, seedCompanies, test, type TestCompany } from "@tests/e2e/companies";
import { seededCompany } from "@tests/e2e/seeded-books";

// By Payee (docs/parity/by-payee.md), on a company of its own whose
// figures are worked by hand.

async function ask(company: TestCompany, query: string, variables: Record<string, unknown>): Promise<void> {
  const response = await fetch(`${company.nodeUrl}/ledgers/${company.ledgerName}/graphql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": company.key },
    body: JSON.stringify({ query, variables })
  });
  const body = (await response.json()) as { errors?: unknown[] };
  if (body.errors) throw new Error(`gl-node refused: ${JSON.stringify(body.errors)}`);
}

type Line = readonly [account: string, number: string, currency?: string];

async function append(company: TestCompany, date: string, payee: string | null, narration: string, lines: readonly Line[]): Promise<void> {
  const postings = lines.map(([account, number, currency = "USD"]) => ({ account, amount: { number, currency } }));
  await ask(company, "mutation($input: TransactionInput!) { appendTransaction(input: $input) { txid } }", { input: { date, payee, narration, postings } });
}

const ACCOUNTS = ["Assets:Checking", "Income:Sales", "Income:Interest", "Expenses:Office:Supplies", "Expenses:Software", "Expenses:Fees"];

/**
 * 2026: Acme pays $5,000 and Globex $1,200, and Globex charges a $30 fee.
 * Amazon: $300 of software, $180 of supplies in two purchases; *AMAZON*,
 * $20. Without a payee: $2.50 of interest, $900 of fees.
 * 2025: Amazon, $75 of supplies, for the dates.
 */
async function payeeBooks(): Promise<TestCompany> {
  const company = await createCompanyOnNode({ personName: "Ana Admin" });
  for (const name of ACCOUNTS) await ask(company, 'mutation($name: String!) { openAccount(name: $name, date: "2025-01-01") }', { name });
  await append(company, "2025-06-01", "Amazon", "Old paper", [["Expenses:Office:Supplies", "75.00"], ["Assets:Checking", "-75.00"]]);
  await append(company, "2026-01-05", "Acme Corp", "Invoice 1", [["Assets:Checking", "5000.00"], ["Income:Sales", "-5000.00"]]);
  await append(company, "2026-01-06", "Globex", "Invoice 2, less a fee", [["Assets:Checking", "1170.00"], ["Expenses:Fees", "30.00"], ["Income:Sales", "-1200.00"]]);
  await append(company, "2026-02-01", "Amazon", "Paper", [["Expenses:Office:Supplies", "100.00"], ["Assets:Checking", "-100.00"]]);
  await append(company, "2026-02-02", "Amazon", "Laptop app", [["Expenses:Software", "300.00"], ["Assets:Checking", "-300.00"]]);
  await append(company, "2026-02-03", "Amazon", "Ink", [["Expenses:Office:Supplies", "80.00"], ["Assets:Checking", "-80.00"]]);
  await append(company, "2026-02-04", "AMAZON", "Tape", [["Expenses:Office:Supplies", "20.00"], ["Assets:Checking", "-20.00"]]);
  await append(company, "2026-03-01", null, "Interest", [["Assets:Checking", "2.50"], ["Income:Interest", "-2.50"]]);
  await append(company, "2026-03-02", null, "Legal fees", [["Expenses:Fees", "900.00"], ["Assets:Checking", "-900.00"]]);
  return company;
}

const YEAR = "reportPeriod=custom&from=2026-01-01&to=2026-12-31";

const CLOSED_ROWS = [
  ["Payee", "Total"],
  ["Income", ""],
  ["Acme Corp", "$5,000.00"],
  ["Globex", "$1,200.00"],
  ["No payee", "$2.50"],
  ["Total for Income", "$6,202.50"],
  ["Expenses", ""],
  ["Amazon", "$480.00"],
  ["Globex", "$30.00"],
  ["AMAZON", "$20.00"],
  ["No payee", "$900.00"],
  ["Total for Expenses", "$1,430.00"],
  ["Net Income", "$4,772.50"]
];

/** A table's rows as text, a cell each. */
async function rows(table: Locator): Promise<string[][]> {
  const found = await table.getByRole("row").all();
  return Promise.all(found.map(async (row) => (await row.locator("th, td").allInnerTexts()).map((text) => text.trim())));
}

async function openByPayee(page: Page, query: string): Promise<Locator> {
  await page.goto(`/app/reports/by-payee?${query}`);
  const table = page.getByRole("table");
  await expect(table.getByRole("cell", { name: "Net Income", exact: true })).toBeVisible();
  return table;
}

// In order, in one worker: one company for the file (a node has ports for 100). The last test adds to its books.
test.describe.configure({ mode: "default" });

let company: TestCompany;

test.beforeAll(async () => {
  company = await payeeBooks();
});

test("a year by payee, the largest first and No payee last, every figure as worked by hand", async ({ page }) => {
  await seedCompanies(page, [company]);
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/graphql")) requests.push(request.postData() ?? "");
  });
  const table = await openByPayee(page, YEAR);
  expect(await rows(table)).toEqual(CLOSED_ROWS);
  expect(requests.filter((body) => body.includes("ByPayee"))).toHaveLength(1);

  const region = page.getByRole("region", { name: "By Payee" });
  await expect(region.getByRole("heading", { level: 2, name: "Income & Expenses by Payee" })).toBeVisible();
  await expect(region.getByText("January 1-December 31, 2026")).toBeVisible();
  await expect(page).toHaveTitle(/By Payee/);
  await expect(page.getByRole("note")).toHaveCount(0);
});

test("a payee opens to its accounts and keeps its total; Expand all and Collapse all", async ({ page }) => {
  await seedCompanies(page, [company]);
  const table = await openByPayee(page, YEAR);
  const amazon = table.getByRole("button", { name: "Amazon", exact: true });
  await expect(amazon).toHaveAttribute("aria-expanded", "false");
  await amazon.click();
  await expect(amazon).toHaveAttribute("aria-expanded", "true");
  expect((await rows(table)).slice(7, 11)).toEqual([
    ["Amazon", "$480.00"],
    ["Software", "$300.00"],
    ["Office › Supplies", "$180.00"],
    ["Globex", "$30.00"]
  ]);
  await amazon.click();
  expect(await rows(table)).toEqual(CLOSED_ROWS);

  await page.getByRole("button", { name: "Expand all" }).click();
  // Seven payees' rows, and the eight accounts under them.
  await expect(table.getByRole("row")).toHaveCount(CLOSED_ROWS.length + 8);

  // Closed, a section's total is on its heading; opened again, its payees are closed.
  await page.getByRole("button", { name: "Collapse all" }).click();
  expect(await rows(table)).toEqual([
    ["Payee", "Total"],
    ["Income", "$6,202.50"],
    ["Expenses", "$1,430.00"],
    ["Net Income", "$4,772.50"]
  ]);
  await table.getByRole("button", { name: "Income", exact: true }).click();
  expect((await rows(table)).slice(1, 6)).toEqual(CLOSED_ROWS.slice(1, 6));
});

test("a payee's amount opens its transactions by account; an account's, that account's only", async ({ page }) => {
  await seedCompanies(page, [company]);
  const table = await openByPayee(page, YEAR);
  await table.getByRole("button", { name: "$480.00: entries for Amazon", exact: true }).click();
  const trail = page.getByRole("navigation", { name: "Drill-down" });
  await expect(trail).toContainText("By Payee");
  await expect(trail).toContainText("Amazon");

  // Neither AMAZON's tape nor last year's paper is Amazon's of this year.
  const supplies = page.getByRole("region", { name: "Expenses › Office › Supplies" });
  await expect.poll(() => rows(supplies.getByRole("table"))).toEqual([
    ["Date", "Description", "Ref #", "Amount"],
    ["02/03/2026", "Ink", "—", "$80.00"],
    ["02/01/2026", "Paper", "—", "$100.00"],
    ["Total", "$180.00"]
  ]);
  await expect(page.getByRole("region", { name: "Expenses › Software" })).toContainText("Laptop app");
  await expect(page.getByText("Total Amazon")).toBeVisible();

  // Back to the summary, with what was open still open.
  await page.getByRole("button", { name: "Back to Summary" }).click();
  await table.getByRole("button", { name: "Amazon", exact: true }).click();
  await table.getByRole("button", { name: "$300.00: entries for Amazon, Software" }).click();
  await expect(page.getByRole("region", { name: "Expenses › Software" })).toContainText("Laptop app");
  await expect(page.getByRole("region", { name: "Expenses › Office › Supplies" })).toHaveCount(0);
  await page.getByRole("button", { name: "Back to Summary" }).click();
  await expect(table.getByRole("button", { name: "Amazon", exact: true })).toHaveAttribute("aria-expanded", "true");
});

test("income shows as the report shows it, and No payee opens only the entries without one", async ({ page }) => {
  await seedCompanies(page, [company]);
  const table = await openByPayee(page, YEAR);
  await table.getByRole("button", { name: "$1,200.00: entries for Globex" }).click();
  const sales = page.getByRole("region", { name: "Income › Sales" });
  await expect(sales).toContainText("Invoice 2, less a fee");
  await expect(sales).not.toContainText("Invoice 1");
  await expect(sales).toContainText("$1,200.00");
  await page.getByRole("button", { name: "Back to Summary" }).click();

  await table.getByRole("button", { name: "$900.00: entries for No payee" }).click();
  const fees = page.getByRole("region", { name: "Expenses › Fees" });
  await expect(fees).toContainText("Legal fees");
  await expect(fees).not.toContainText("less a fee");

  // Another period shows the summary again, for its own dates.
  await page.getByLabel("From", { exact: true }).fill("2025-01-01");
  await expect(table.getByRole("button", { name: "$555.00: entries for Amazon" })).toBeVisible();
});

test("a period with nothing in it, a section with nothing, and From after To", async ({ page }) => {
  await seedCompanies(page, [company]);
  await page.goto("/app/reports/by-payee?reportPeriod=custom&from=2030-01-01&to=2030-12-31");
  await expect(page.getByText("No income or expense activity in this period.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Expand all" })).toHaveCount(0);

  const table = await openByPayee(page, "reportPeriod=custom&from=2025-01-01&to=2025-12-31");
  expect(await rows(table)).toEqual([
    ["Payee", "Total"],
    ["Income", ""],
    ["No income this period."],
    ["Total for Income", "0.00"],
    ["Expenses", ""],
    ["Amazon", "$75.00"],
    ["Total for Expenses", "$75.00"],
    ["Net Income", "-$75.00"]
  ]);

  const requests: string[] = [];
  page.on("request", (request) => {
    if ((request.postData() ?? "").includes("ByPayee")) requests.push(request.url());
  });
  await page.goto("/app/reports/by-payee?reportPeriod=custom&from=2026-12-31&to=2026-01-01");
  await expect(page.getByText("From is after To. Choose an earlier From date.")).toBeVisible();
  expect(requests).toEqual([]);
});

test("Standard Reports lists it, the tabs keep the period, and Net Income is the Profit and Loss's", async ({ page }) => {
  await seedCompanies(page, [company]);
  await page.goto("/app/reports");
  await page.getByRole("main").getByRole("link", { name: "By Payee" }).click();
  await expect(page).toHaveURL(/\/app\/reports\/by-payee$/);
  await expect(page.getByRole("heading", { level: 1, name: "By Payee" })).toBeVisible();

  await openByPayee(page, YEAR);
  const tabs = page.getByRole("navigation", { name: "Reports" });
  await expect(tabs.getByRole("link", { name: "By Payee" })).toHaveAttribute("aria-current", "page");
  await tabs.getByRole("link", { name: "Profit and Loss" }).click();
  await expect(page).toHaveURL(new RegExp(`/app/reports/profit-loss\\?${YEAR}$`));
  await expect(page.getByRole("row", { name: /^Net Income/ })).toContainText("$4,772.50");
});

test("more payees than gl-node lists: the card says to choose a shorter period, and one works", async ({ page }) => {
  await seedCompanies(page, [seededCompany("payees")]);
  await page.goto(`/app/reports/by-payee?${YEAR}`);
  await expect(page.getByText("This period has too many payees to show. Choose a shorter period.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Expand all" })).toHaveCount(0);

  await page.getByLabel("To", { exact: true }).fill("2026-01-31");
  await expect(page.getByRole("button", { name: "$1.00: entries for Vendor 1" })).toBeVisible();
});

test("a payee paid in two currencies shows each on its own line, never converted", async ({ page }) => {
  await append(company, "2026-04-01", "Amazon", "Paper from Berlin", [["Expenses:Office:Supplies", "9.00", "EUR"], ["Assets:Checking", "-9.00", "EUR"]]);
  await seedCompanies(page, [company]);
  const table = await openByPayee(page, YEAR);
  const amazon = table.getByRole("row").filter({ has: page.getByRole("button", { name: "Amazon", exact: true }) });
  await expect(amazon.locator("td").last()).toHaveText("€9.00$480.00");
});
