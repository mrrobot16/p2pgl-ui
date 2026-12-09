import { expect, test, type Locator, type Page } from "@playwright/test";

import { bankCompany, connectSandboxBank, fillInbox, mapSandboxAccount } from "@tests/e2e/bank-companies";
import { createCompanyOnNode, grantKey, seedCompanies, type TestCompany } from "@tests/e2e/companies";

// Home (docs/parity/home.md), on a company whose figures are worked by hand. The browser's day is fixed, so "this year" is always 2026.

const TODAY = new Date(2026, 5, 15, 14, 0);

async function ask(company: TestCompany, query: string, variables: Record<string, unknown>): Promise<void> {
  const response = await fetch(`${company.nodeUrl}/ledgers/${company.ledgerName}/graphql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": company.key },
    body: JSON.stringify({ query, variables })
  });
  const body = (await response.json()) as { errors?: unknown[] };
  if (body.errors) throw new Error(`gl-node refused: ${JSON.stringify(body.errors)}`);
}

async function openAccount(company: TestCompany, name: string, type: string): Promise<void> {
  await ask(company, 'mutation($name: String!, $metadata: [MetadataInput!]) { openAccount(name: $name, date: "2025-01-01", metadata: $metadata) }', { name, metadata: [{ key: "ui-type", value: type }] });
}

async function move(company: TestCompany, date: string, from: string, to: string, number: string, currency = "USD"): Promise<void> {
  const postings = [
    { account: to, amount: { number, currency } },
    { account: from, amount: { number: `-${number}`, currency } }
  ];
  await ask(company, "mutation($input: TransactionInput!) { appendTransaction(input: $input) { txid } }", { input: { date, narration: `${from} to ${to}`, postings } });
}

const ACCOUNTS = [
  ["Assets:Checking", "bank"],
  ["Assets:Euros", "bank"],
  ["Liabilities:Visa", "credit-card"],
  ["Income:Sales", "income"],
  ["Income:Interest", "other-income"],
  ["Expenses:Materials", "cost-of-goods-sold"],
  ["Expenses:Rent", "expenses"],
  ["Expenses:Travel", "expenses"],
  ["Expenses:Meals", "expenses"],
  ["Expenses:Legal", "expenses"],
  ["Expenses:Office:Paper", "expenses"],
  ["Expenses:Post", "expenses"],
  ["Expenses:Fines", "other-expense"]
] as const;

/**
 * To June 15 last year: $1,000 of sales less $400 rent, 600. In August, 500
 * more. This year: 2,000 of sales and 100 of interest, less 1,100 of
 * costs, 100 of them on the card: 1,000. And €70 of sales.
 */
async function smallBusiness(): Promise<TestCompany> {
  const company = await createCompanyOnNode({ personName: "Ana Admin" });
  for (const [name, type] of ACCOUNTS) await openAccount(company, name, type);
  await move(company, "2025-03-10", "Income:Sales", "Assets:Checking", "1000.00");
  await move(company, "2025-03-11", "Assets:Checking", "Expenses:Rent", "400.00");
  await move(company, "2025-08-01", "Income:Sales", "Assets:Checking", "500.00");
  await move(company, "2026-02-01", "Income:Sales", "Assets:Checking", "2000.00");
  await move(company, "2026-02-05", "Income:Interest", "Assets:Checking", "100.00");
  const costs = { "Expenses:Materials": "300.00", "Expenses:Rent": "250.00", "Expenses:Travel": "200.00", "Expenses:Meals": "150.00", "Expenses:Office:Paper": "50.00", "Expenses:Post": "40.00", "Expenses:Fines": "10.00" };
  for (const [account, number] of Object.entries(costs)) await move(company, "2026-03-02", "Assets:Checking", account, number);
  await move(company, "2026-03-03", "Liabilities:Visa", "Expenses:Legal", "100.00");
  await move(company, "2026-04-01", "Income:Sales", "Assets:Euros", "70.00", "EUR");
  return company;
}

const card = (page: Page, name: string): Locator => page.getByRole("region", { name, exact: true });
const actions = (page: Page): Locator => page.getByRole("group", { name: "Create actions" });

async function openHome(page: Page, company: TestCompany): Promise<void> {
  await page.clock.setFixedTime(TODAY);
  await seedCompanies(page, [company]);
  await page.goto("/");
}

/** The operations sent to gl-node from now on, with their variables. */
function watchRequests(page: Page): { query: string; variables: Record<string, unknown> }[] {
  const sent: { query: string; variables: Record<string, unknown> }[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/graphql")) sent.push(request.postDataJSON() as (typeof sent)[number]);
  });
  return sent;
}

// In order, in one worker: one company for the file (a node has ports for 100).
test.describe.configure({ mode: "default" });

let company: TestCompany;

test.beforeAll(async () => {
  company = await smallBusiness();
});

test("the greeting and the cards, every figure as worked by hand and as the reports say", async ({ page }) => {
  await openHome(page, company);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Good afternoon, Ana!");
  await expect(page.getByRole("navigation", { name: "Shortcuts" }).getByRole("link")).toHaveText(["Reports", "Accounting"]);

  const profit = card(page, "Profit & loss");
  await expect(profit).toContainText("January 1-June 15, 2026");
  await expect(profit).toContainText("Net profit$1,000.00");
  await expect(profit).toContainText("Up 67% from last year");
  await expect(profit).toContainText("Income$2,100.00");
  await expect(profit).toContainText("Expenses$1,100.00");

  const expenses = card(page, "Expenses");
  await expect(expenses).toContainText("Spending$1,100.00");
  await expect(expenses).toContainText("Up 175% from last year");
  await expect(expenses.getByRole("listitem")).toHaveText(["Materials$300.00", "Rent$250.00", "Travel$200.00", "Meals$150.00", "Legal$100.00", "Other$100.00"]);

  // Only the books' balances: this node doesn't hold the company's banks.
  await expect(card(page, "Bank accounts").getByRole("listitem")).toHaveText(["Assets › CheckingIn newGL$2,200.00", "Assets › EurosIn newGL€70.00", "Liabilities › VisaIn newGL$100.00"]);

  const cash = card(page, "Cash flow");
  await expect(cash).toContainText("Today's cash balance$2,200.00");
  const months = cash.getByRole("list", { name: "Cash balance by month" }).getByRole("listitem");
  await expect(months).toHaveCount(12);
  await expect(months.nth(0)).toHaveText("July 31, 2025: $600.00");
  await expect(months.nth(1)).toHaveText("August 31, 2025: $1,100.00");
  await expect(months.nth(7)).toHaveText("February 28, 2026: $3,200.00");
  await expect(months.nth(11)).toHaveText("June 15, 2026: $2,200.00");
  await months.nth(7).focus();
  await expect(months.nth(7).getByText("$3,200.00").locator("..")).toHaveCSS("opacity", "1");

  await cash.getByRole("link", { name: "View cash flow" }).click();
  await expect(page.getByRole("row").filter({ hasText: "Cash at end of period" })).toContainText("$2,200.00");
  await page.getByRole("link", { name: "Home", exact: true }).click();
  await profit.getByRole("link", { name: "View full report" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Profit and Loss" })).toBeVisible();
  await expect(page.getByRole("main").getByText("January 1-June 15, 2026")).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: /^Net Income/ })).toContainText("$1,000.00");
});

test("the period and the comparison: presets, custom dates, and none", async ({ page }) => {
  await openHome(page, company);
  const profit = card(page, "Profit & loss");
  const expenses = card(page, "Expenses");
  await expect(profit).toContainText("from last year");

  await page.getByLabel("Compare to").selectOption({ label: "Period before" });
  await expect(profit).toContainText("Up 100% from the period before");
  await expect(expenses).toContainText("Nothing to compare");

  await page.getByLabel("Compare to").selectOption({ label: "Custom dates" });
  const comparison = page.getByRole("group", { name: "Comparison dates" });
  await comparison.getByLabel("From").fill("2025-03-01");
  await expect(comparison.getByLabel("To")).toHaveValue("2025-12-31");
  await expect(profit).toContainText("Down 9% from March 1-December 31, 2025");

  await page.getByLabel("Compare to").selectOption({ label: "No comparison" });
  await expect(profit).not.toContainText("Down");

  await page.getByLabel("Period", { exact: true }).selectOption({ label: "This month" });
  await expect(profit).toContainText("No entries in this period.");
  await expect(expenses).toContainText("No entries in this period.");

  await page.getByLabel("Period", { exact: true }).selectOption({ label: "Custom dates" });
  const period = page.getByRole("group", { name: "Period dates" });
  await period.getByLabel("From").fill("2026-03-01");
  await expect(profit).toContainText("Net profit-$1,100.00");
  await profit.getByRole("link", { name: "View full report" }).click();
  await expect(page).toHaveURL(/reportPeriod=custom&from=2026-03-01&to=2026-06-30/);
  await page.goBack();

  // From after To is never asked: the cards say so, and the accounts stay.
  await expect(profit).toContainText("-$1,100.00");
  const sent = watchRequests(page);
  await page.getByRole("group", { name: "Period dates" }).getByLabel("From").fill("2026-07-01");
  await expect(profit).toContainText("From is after To. Choose an earlier From date.");
  await expect(expenses).toContainText("From is after To. Choose an earlier From date.");
  await expect(card(page, "Bank accounts")).toContainText("$2,200.00");
  expect(sent.filter((request) => request.variables.withFigures === true)).toEqual([]);
});

test("several currencies: a menu, starting on the one most accounts use", async ({ page }) => {
  await openHome(page, company);
  const currency = page.getByLabel("Currency");
  await expect(currency).toHaveValue("USD");
  await expect(currency.locator("option")).toHaveText(["USD", "EUR"]);
  await currency.selectOption("EUR");
  await expect(card(page, "Profit & loss")).toContainText("Net profit€70.00");
  await expect(card(page, "Profit & loss")).toContainText("Nothing to compare");
  await expect(card(page, "Expenses")).toContainText("Spending€0.00");
  await expect(card(page, "Cash flow")).toContainText("€70.00");
  await page.reload();
  await expect(currency).toHaveValue("EUR");
});

test("each action opens its form, ready to fill in", async ({ page }) => {
  await openHome(page, company);
  await expect(actions(page).getByRole("button")).toHaveText(["Record expense", "Add bank deposit", "Write check", "Journal entry", "Add account"]);

  // A card takes an expense, but no check.
  await actions(page).getByRole("button", { name: "Record expense" }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Assets › Checking", "Assets › Euros", "Liabilities › Visa"]);
  await page.getByRole("menuitem", { name: "Liabilities › Visa" }).click();
  await expect(page.getByRole("heading", { name: "Credit Card Register" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel" })).toBeVisible();
  await expect(page.getByRole("table")).toContainText("Expense");
  await expect(page).toHaveURL(/\/app\/register\?account=Liabilities%3AVisa$/);
  // Closed, it stays closed; and the rail's way back isn't asked to start one.
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Cancel" })).toHaveCount(0);

  await page.getByRole("link", { name: "Go to home" }).click();
  await actions(page).getByRole("button", { name: "Write check" }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Assets › Checking", "Assets › Euros"]);
  await page.getByRole("menuitem", { name: "Assets › Checking" }).click();
  await expect(page.getByRole("heading", { name: "Bank Register" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel" })).toBeVisible();

  await page.getByRole("link", { name: "Go to home" }).click();
  await actions(page).getByRole("button", { name: "Journal entry" }).click();
  await expect(page).toHaveURL(/\/app\/journal$/);

  await page.goto("/");
  await actions(page).getByRole("button", { name: "Add account" }).click();
  const panel = page.getByRole("dialog");
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: "Cancel" }).click();
  await expect(panel).toHaveCount(0);
  await expect(page).toHaveURL(/\/app\/chart-of-accounts$/);

  await page.getByRole("link", { name: "Go to home" }).click();
  await card(page, "Bank accounts").getByRole("button", { name: "Go to registers" }).click();
  await page.getByRole("menuitem", { name: "Assets › Euros" }).click();
  await expect(page).toHaveURL(/\/app\/register\?account=Assets%3AEuros$/);
  await expect(page.getByRole("button", { name: "Add check" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel" })).toHaveCount(0);
});

test("a read-only key sees the figures and no actions, here or in Customize", async ({ page }) => {
  await openHome(page, await grantKey(company, "READ", "Rita Reader"));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Good afternoon, Rita!");
  await expect(card(page, "Profit & loss")).toContainText("$1,000.00");
  await expect(actions(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Customize" }).click();
  const panel = page.getByRole("dialog", { name: "Customize Home" });
  await expect(panel.getByRole("checkbox")).toHaveCount(6);
  await expect(panel.getByRole("checkbox", { name: "Create actions" })).toHaveCount(0);
});

test("Customize hides and moves parts, and they stay after a reload and after signing out", async ({ page }) => {
  await openHome(page, company);
  await expect(card(page, "Cash flow")).toContainText("$2,200.00");
  await page.getByRole("button", { name: "Customize" }).click();
  const panel = page.getByRole("dialog", { name: "Customize Home" });
  await panel.getByRole("checkbox", { name: "Shortcuts" }).uncheck();
  await panel.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("navigation", { name: "Shortcuts" })).toBeVisible();

  await page.getByRole("button", { name: "Customize" }).click();
  await expect(panel.getByRole("checkbox", { name: "Shortcuts" })).toBeChecked();
  await panel.getByRole("checkbox", { name: "Shortcuts" }).uncheck();
  await panel.getByRole("checkbox", { name: "Write check" }).uncheck();
  await panel.getByRole("checkbox", { name: "Cash flow" }).uncheck();
  await panel.getByRole("button", { name: "Move Bank accounts up" }).click();
  await panel.getByRole("button", { name: "Move Bank accounts up" }).click();
  await panel.getByRole("button", { name: "Move Business at a glance up" }).click();
  await panel.getByRole("button", { name: "Save" }).click();

  const regions = page.getByRole("region", { name: "Business at a glance" }).getByRole("heading", { level: 3 });
  async function expectCustomized() {
    await expect(page.getByRole("navigation", { name: "Shortcuts" })).toHaveCount(0);
    await expect(regions).toHaveText(["Bank accounts", "Profit & loss", "Expenses"]);
    await expect(actions(page).getByRole("button")).toHaveText(["Record expense", "Add bank deposit", "Journal entry", "Add account"]);
    const [glance, create] = await Promise.all([page.getByRole("region", { name: "Business at a glance" }).boundingBox(), actions(page).boundingBox()]);
    expect(glance?.y ?? 0).toBeLessThan(create?.y ?? 0);
  }
  await expectCustomized();

  // A hidden card's figures aren't asked for.
  const sent = watchRequests(page);
  await page.reload();
  await expect(card(page, "Profit & loss")).toContainText("$1,000.00");
  await expectCustomized();
  expect(sent.filter((request) => request.query.includes("cashFlowStatements"))).toEqual([]);

  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  // Signed in again in another tab of this browser.
  const again = await page.context().newPage();
  await openHome(again, company);
  await expect(card(again, "Profit & loss")).toContainText("$1,000.00");
  await expect(card(again, "Cash flow")).toHaveCount(0);
  // Another person of the company has their own.
  const other = await page.context().newPage();
  await openHome(other, await grantKey(company, "READ", "Omar Other"));
  await expect(card(other, "Cash flow")).toContainText("$2,200.00");

  await again.getByRole("button", { name: "Customize" }).click();
  await again.getByRole("button", { name: "Reset to standard" }).click();
  await again.getByRole("button", { name: "Save" }).click();
  await expect(card(again, "Cash flow")).toContainText("$2,200.00");
  await expect(again.getByRole("navigation", { name: "Shortcuts" })).toBeVisible();
});

test("a card whose figures fail says so with Try again, and the others stay", async ({ page }) => {
  let refuse = true;
  await page.route("**/graphql", async (route) => {
    if (refuse && route.request().postData()?.includes("cashFlowStatements")) await route.abort();
    else await route.continue();
  });
  await openHome(page, company);
  await expect(card(page, "Cash flow").getByRole("alert")).toBeVisible();
  await expect(card(page, "Profit & loss")).toContainText("$1,000.00");
  refuse = false;
  await card(page, "Cash flow").getByRole("button", { name: "Try again" }).click();
  await expect(card(page, "Cash flow")).toContainText("$2,200.00");
});

test("new books say there's nothing yet, and an expense starts with adding a bank account; with one account, straight in its register", async ({ page }) => {
  const empty = await createCompanyOnNode({ personName: "Nia New" });
  await openHome(page, empty);
  await expect(card(page, "Profit & loss")).toContainText("No entries in this period.");
  await expect(card(page, "Expenses")).toContainText("No entries in this period.");
  await expect(card(page, "Bank accounts")).toContainText("No bank accounts yet.");
  await expect(card(page, "Cash flow")).toContainText("No cash yet.");
  await expect(page.getByLabel("Currency")).toHaveCount(0);
  await actions(page).getByRole("button", { name: "Record expense" }).click();
  await page.getByRole("menuitem", { name: "Add a bank account first" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();

  await openAccount(empty, "Assets:Till", "bank");
  await page.goto("/");
  await expect(card(page, "Bank accounts").getByRole("listitem")).toHaveText([/^Assets › TillIn newGL/]);
  await actions(page).getByRole("button", { name: "Add bank deposit" }).click();
  await expect(page).toHaveURL(/\/app\/register\?account=Assets%3ATill$/);
  await expect(page.getByRole("button", { name: "Cancel" })).toBeVisible();
});

test("connected banks: the bank's balance, the books', when it was read, and what waits to be reviewed", async ({ page }) => {
  const banks = bankCompany("home-banks");
  test.skip(banks === null, "Needs Plaid's sandbox credentials in .env (E2E_PLAID_CLIENT_ID, E2E_PLAID_SECRET).");
  if (banks === null) return;
  test.setTimeout(90_000);
  const bank = await connectSandboxBank(banks);
  await mapSandboxAccount(banks, bank, "Plaid Checking", "Assets:Bank:Checking");
  await mapSandboxAccount(banks, bank, "Plaid Credit Card", "Liabilities:Card:Visa");
  await fillInbox(banks, bank);

  await seedCompanies(page, [banks.writer]);
  await page.goto("/");
  const accounts = card(page, "Bank accounts").getByRole("listitem");
  await expect(accounts).toHaveCount(2);
  await expect(accounts.nth(0)).toContainText(/Assets › Bank › CheckingBank balance\$[\d,.]+In newGL\$0\.00Updated (just now|\d+ minutes? ago)\d+ to review/);
  // What's owed on a card is positive, as everywhere.
  await expect(accounts.nth(1)).toContainText(/Liabilities › Card › VisaBank balance\$[\d,.]+In newGL\$0\.00/);
  await accounts.nth(0).getByRole("link", { name: /to review/ }).click();
  await expect(page).toHaveURL(/\/app\/banking\?account=Assets%3ABank%3AChecking/);

  // A key that can't post sees the balances, and nothing to review.
  const reading = await page.context().newPage();
  await seedCompanies(reading, [banks.reader]);
  await reading.goto("/");
  await expect(card(reading, "Bank accounts")).toContainText("Bank balance");
  await expect(card(reading, "Bank accounts")).not.toContainText("to review");

  // The chart of accounts shows the banks' balances too (docs/parity/chart-of-accounts.md, step 29), to the same key.
  await reading.goto("/app/chart-of-accounts");
  const bankBalance = (label: string) => reading.getByRole("row").filter({ has: reading.getByText(label, { exact: true }) }).getByRole("cell").nth(5);
  await expect(bankBalance("Checking")).toHaveText(/^\$[\d,]+\.\d\d$/);
  // What's owed on a card is positive.
  await expect(bankBalance("Visa")).toHaveText(/^\$[\d,]+\.\d\d$/);
  await expect(bankBalance("Savings")).toHaveText("");
  await expect(reading.getByRole("table").getByTitle(/^As of \d\d\/\d\d\/\d{4}, .*, from First Platypus Bank$/)).toHaveCount(2);
});
