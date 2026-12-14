import { expect, type Locator, type Page } from "@playwright/test";
import Big from "big.js";

import { formatAmount } from "@/lib/money/format-amount";
import { formatShortDate } from "@/lib/reports/dates";
import { askBank, bankCompany, bankSays, connectSandboxBank, fillInbox, mapSandboxAccount, type BankTestCompany, type InboxTransaction } from "@tests/e2e/bank-companies";
import { grantKey, seedCompanies, test, type TestCompany } from "@tests/e2e/companies";
import { seededCompany } from "@tests/e2e/seeded-books";

// Editing part 1b on gl-node 0.10.0 (docs/parity/editing.md, *When the bank
// changes a posted transaction*), in Plaid's sandbox: two transactions
// posted from the bank, then one changed by the bank (a day later, $1.25
// more) and one withdrawn. The register, *Posted*, the header's count, the
// Transactions list and the window show it; the window's buttons follow the
// bank. One company for the lot; the tests run in order.

test.describe.configure({ mode: "default" });

const REGISTER = "/app/register?account=Assets%3ABank%3AChecking";
const INBOX_FIELDS = "transactionId itemId accountId date amount { number currency } payee description";

type Posted = { transaction: InboxTransaction; shownDate: string };
type Story = { company: BankTestCompany; changed: Posted; withdrawn: Posted; now: { date: string; amount: string } };
let story: Story | null = null;

function told(): Story {
  test.skip(bankCompany("entry-bank-change") === null, "Plaid's sandbox credentials aren't in .env (E2E_PLAID_CLIENT_ID, E2E_PLAID_SECRET)");
  test.skip(story === null, "needs the bank the first test connected");
  return story as Story;
}

async function waiting(company: TestCompany): Promise<InboxTransaction[]> {
  return ((await askBank(company, `{ bankInbox(first: 1000) { transactions { ${INBOX_FIELDS} } } }`)).bankInbox as { transactions: InboxTransaction[] }).transactions;
}

/** The day after an ISO date. */
function nextDay(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + 1);
  return day.toISOString().slice(0, 10);
}

/** A register row, by the date its button names. */
function registerRow(page: Page, shownDate: string): Locator {
  return page.getByRole("row").filter({ has: page.getByRole("button", { name: `${shownDate}: open this transaction` }) });
}

async function openWindow(page: Page, company: TestCompany, shownDate: string): Promise<Locator> {
  await seedCompanies(page, [company]);
  await page.goto(REGISTER);
  await page.getByRole("button", { name: `${shownDate}: open this transaction` }).click();
  const window = page.getByRole("dialog", { name: "Transaction" });
  await expect(window.getByRole("heading", { name: "History" })).toBeVisible();
  return window;
}

test.beforeAll(async ({}, testInfo) => {
  const company = bankCompany("entry-bank-change");
  if (company === null) return;
  testInfo.setTimeout(90_000);
  const sandbox = await connectSandboxBank(company);
  await mapSandboxAccount(company, sandbox, "Plaid Checking", "Assets:Bank:Checking");
  await fillInbox(company, sandbox);
  // Two whose dates no other transaction has, so each row's button is its own.
  const inbox = await waiting(company.writer);
  const alone = inbox.filter((each) => inbox.filter((other) => other.date === each.date).length === 1 && new Big(each.amount.number).abs().lt(1000));
  const [changed, withdrawn] = alone;
  for (const transaction of [changed, withdrawn]) {
    await askBank(company.writer, 'mutation($id: String!) { classifyBankTransactions(items: [{ transactionId: $id, account: "Expenses:Office" }]) { ok } }', { id: transaction.transactionId });
  }
  const now = { date: nextDay(changed.date), amount: new Big(changed.amount.number).minus("1.25").toFixed(2) };
  await bankSays(company.admin, [
    { transaction: changed, now },
    { transaction: withdrawn, now: "withdrawn" }
  ]);
  story = { company, now, changed: { transaction: changed, shownDate: formatShortDate(changed.date) }, withdrawn: { transaction: withdrawn, shownDate: formatShortDate(withdrawn.date) } };
});

test("the register and Posted mark what the bank did; the header counts them and opens Posted with only those", async ({ page }) => {
  const { company, changed, withdrawn, now } = told();
  await seedCompanies(page, [company.writer]);
  await page.goto(REGISTER);
  const changedBadge = registerRow(page, changed.shownDate).getByText("Changed by bank", { exact: true });
  await expect(changedBadge).toBeVisible();
  await changedBadge.hover();
  await expect(registerRow(page, changed.shownDate).getByRole("tooltip")).toHaveText(`Your bank now has ${formatShortDate(now.date)}, ${formatAmount({ number: now.amount, currency: "USD" })}.`);
  await expect(registerRow(page, withdrawn.shownDate).getByText("Removed by bank", { exact: true })).toBeVisible();
  await expect(registerRow(page, withdrawn.shownDate).getByRole("tooltip")).toHaveText("Your bank withdrew it.");

  await page.goto("/app/banking?account=Assets%3ABank%3AChecking");
  await page.getByRole("button", { name: "2 changed by your bank" }).click();
  await expect(page.getByRole("tab", { name: "Posted" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Only the transactions your bank changed.")).toBeVisible();
  const posted = page.getByRole("table");
  await expect(posted.getByRole("row")).toHaveCount(3);
  await expect(posted.getByText("Changed by bank", { exact: true })).toBeVisible();
  await expect(posted.getByText("Removed by bank", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Show all" }).click();
  await expect(page.getByText("Only the transactions your bank changed.")).toHaveCount(0);
  // Every posted one: the two, and none else here (the test posted only these).
  await expect(posted.getByRole("row")).toHaveCount(3);
  await expect(page).not.toHaveURL(/posted=changed/);
});

test("the Transactions list's Changed by bank lists those two", async ({ page }) => {
  const { company, changed, withdrawn } = told();
  await seedCompanies(page, [company.writer]);
  await page.goto("/app/transactions?reportPeriod=all_dates");
  await page.getByRole("combobox", { name: "Show", exact: true }).selectOption("changed");
  await expect(page).toHaveURL(/show=changed/);
  await expect(page.getByRole("button", { name: /: open this transaction$/ })).toHaveCount(2);
  for (const shownDate of [changed.shownDate, withdrawn.shownDate]) await expect(page.getByRole("button", { name: `${shownDate}: open this transaction` })).toBeVisible();
});

test("a company the bank changed nothing of: No transactions changed by your bank.", async ({ page }) => {
  await seedCompanies(page, [await grantKey(seededCompany("small"), "READ", "E2E Bank change reader")]);
  await page.goto("/app/transactions?reportPeriod=all_dates&show=changed");
  await expect(page.getByText("No transactions changed by your bank.")).toBeVisible();
});

test("a read key sees the window's note, and no button", async ({ page }) => {
  const { company, changed } = told();
  const window = await openWindow(page, company.reader, changed.shownDate);
  await expect(window.getByText(/^Your bank changed this transaction:/)).toBeVisible();
  await expect(window.getByRole("button", { name: "Use the bank's version" })).toHaveCount(0);
});

test("Use the bank's version deletes it back to Pending at once, as the bank has it now", async ({ page }) => {
  const { company, changed, now } = told();
  const window = await openWindow(page, company.writer, changed.shownDate);
  const bankNow = formatAmount({ number: now.amount, currency: "USD" });
  const wasPosted = formatAmount(changed.transaction.amount);
  await expect(window.getByText(`Your bank changed this transaction: now ${formatShortDate(now.date)}, ${bankNow}. It was posted as ${changed.shownDate}, ${wasPosted}.`)).toBeVisible();
  await window.getByRole("button", { name: "Use the bank's version" }).click();
  await expect(page.getByText("Transaction deleted. It's back in Pending.")).toBeVisible();
  await expect(window).toHaveCount(0);
  const back = (await waiting(company.writer)).find((each) => each.transactionId === changed.transaction.transactionId);
  expect(back && [back.date, new Big(back.amount.number).toFixed(2)]).toEqual([now.date, now.amount]);
});

test("a withdrawn one: Delete it asks first, and nothing goes back to Pending", async ({ page }) => {
  const { company, withdrawn } = told();
  const window = await openWindow(page, company.writer, withdrawn.shownDate);
  await expect(window.getByText("Your bank withdrew this transaction. It's still in your books.")).toBeVisible();
  await window.getByRole("button", { name: "Delete it" }).click();
  const question = page.getByRole("dialog", { name: "Delete this transaction?" });
  // It can't go back to Pending: the usual question, with no choice.
  await expect(question.getByRole("radio")).toHaveCount(0);
  await question.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Transaction deleted. Your bank has removed it, so it isn't in Pending.")).toBeVisible();
  expect((await waiting(company.writer)).map((each) => each.transactionId)).not.toContain(withdrawn.transaction.transactionId);

  // Both followed: the header's count is gone.
  await page.goto("/app/banking?account=Assets%3ABank%3AChecking");
  await expect(page.getByRole("heading", { level: 1, name: "Bank transactions" })).toBeVisible();
  await expect(page.getByRole("button", { name: /changed by your bank$/ })).toHaveCount(0);
});
