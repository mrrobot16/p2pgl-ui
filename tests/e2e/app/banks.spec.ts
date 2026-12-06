import { expect, test, type Page } from "@playwright/test";

import { SANDBOX_INSTITUTION_NAME, askBank, bankCompany, type BankCompanyName, type BankTestCompany } from "@tests/e2e/bank-companies";
import { seedCompanies, type TestCompany } from "@tests/e2e/companies";
import { seededCompany } from "@tests/e2e/seeded-books";

// Connecting banks and choosing their accounts (docs/parity/banks.md),
// against Plaid's sandbox. Each test has a company of its own with Plaid
// on (tests/e2e/bank-companies.ts); the test connects Plaid's sandbox bank
// through gl-node directly, as Plaid Link's own screens are Plaid's.

const SKIP_REASON = "Plaid's sandbox credentials aren't in .env (E2E_PLAID_CLIENT_ID, E2E_PLAID_SECRET)";

function companyFor(name: BankCompanyName): BankTestCompany {
  const company = bankCompany(name);
  test.skip(company === null, SKIP_REASON);
  return company as BankTestCompany;
}

type Bank = { itemId: string; accounts: { accountId: string; name: string; ledgerAccount: string | null }[] };

async function connectSandboxBank(company: BankTestCompany): Promise<Bank> {
  const data = await askBank(company.admin, "mutation { connectSandboxBank { itemId accounts { accountId name ledgerAccount } } }");
  return data.connectSandboxBank as Bank;
}

function accountNamed(bank: Bank, name: string): string {
  const found = bank.accounts.find((account) => account.name === name);
  if (!found) throw new Error(`No sandbox account ${name}`);
  return found.accountId;
}

async function mapAccount(company: BankTestCompany, bank: Bank, name: string, ledgerAccount: string): Promise<void> {
  await askBank(company.admin, "mutation($item: String!, $account: String!, $ledger: String!) { mapBankAccount(itemId: $item, accountId: $account, ledgerAccount: $ledger) { itemId } }", {
    item: bank.itemId,
    account: accountNamed(bank, name),
    ledger: ledgerAccount
  });
}

async function banksOnNode(company: TestCompany): Promise<Bank[]> {
  return (await askBank(company, "{ connectedBanks { itemId accounts { accountId name ledgerAccount } } }")).connectedBanks as Bank[];
}

async function openBanking(page: Page, company: TestCompany): Promise<void> {
  await seedCompanies(page, [company]);
  await page.goto("/app/banking");
  await expect(page.getByRole("heading", { level: 1, name: "Bank transactions" })).toBeVisible();
}

async function chooseImport(page: Page, bankAccount: string, ledgerAccount: string): Promise<void> {
  const field = page.getByLabel(`Import to, ${bankAccount}`);
  await field.click();
  await field.fill(ledgerAccount.split(" › ").at(-1) ?? ledgerAccount);
  await page.getByRole("listbox").getByRole("option", { name: ledgerAccount }).click();
}

test("a node that doesn't hold the company's banks leaves Bank Transactions out, and its address says why", async ({ page }) => {
  await seedCompanies(page, [seededCompany("small")]);
  await page.goto("/app/chart-of-accounts");
  await expect(page.getByRole("heading", { level: 1, name: "Chart of accounts" })).toBeVisible();
  await page.getByRole("button", { name: "Show sub menu" }).click();
  await expect(page.getByRole("link", { name: "Chart of Accounts" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Bank Transactions" })).toHaveCount(0);

  await page.goto("/app/banking");
  await expect(page.getByText("Bank connections aren't set up on this node.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Link account" })).toHaveCount(0);
});

test("with no bank yet, Link account opens Plaid Link", async ({ page }) => {
  const company = companyFor("bank-empty");
  await openBanking(page, company.admin);
  await expect(page.getByText("Connect your bank to bring in its transactions.")).toBeVisible();
  await page.getByRole("button", { name: "Link account" }).first().click();
  // Plaid's script and Link come from Plaid's servers, slower when many tests reach the sandbox at once.
  await expect(page.locator('iframe[id^="plaid-link-iframe"]')).toBeVisible({ timeout: 40_000 });
});

test("choosing a connected bank's accounts gives a card each; Stop importing takes one away", async ({ page }) => {
  const company = companyFor("bank-choose");
  await connectSandboxBank(company);
  await openBanking(page, company.admin);
  await expect(page.getByText("Choose which accounts to import")).toBeVisible();
  await page.getByRole("button", { name: "Choose accounts" }).click();

  const panel = page.getByRole("dialog", { name: `${SANDBOX_INSTITUTION_NAME} accounts` });
  await expect(panel.getByRole("listitem", { name: "Plaid Checking ••0000" })).toContainText("Checking");
  await chooseImport(page, "Plaid Checking ••0000", "Assets › Bank › Checking");
  await chooseImport(page, "Plaid Credit Card ••3333", "Liabilities › Card › Visa");
  await panel.getByLabel("Import from, Plaid Credit Card ••3333").fill("2026-02-01");
  // A choice erased with Delete is Not imported again.
  await chooseImport(page, "Plaid Saving ••1111", "Assets › Bank › Savings");
  const saving = panel.getByLabel("Import to, Plaid Saving ••1111");
  await saving.click();
  await saving.press("ControlOrMeta+a");
  await saving.press("Delete");
  await saving.press("Tab");
  await expect(saving).toHaveValue("");
  await expect(saving).toHaveAttribute("placeholder", "Not imported");
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel).toHaveCount(0);
  // Save mapped them, so the page fetched the bank: a new sandbox bank may have nothing to give yet.
  await expect(page.getByText(new RegExp(`^\\d+ new transactions? from ${SANDBOX_INSTITUTION_NAME}$|^No transactions from ${SANDBOX_INSTITUTION_NAME} yet\\.$`))).toBeVisible({ timeout: 30_000 });

  const cards = page.getByRole("list").filter({ has: page.getByRole("listitem", { name: "Assets › Bank › Checking" }) });
  await expect(cards.getByRole("listitem")).toHaveCount(2);
  await expect(cards.getByRole("listitem", { name: "Liabilities › Card › Visa" })).toContainText(`${SANDBOX_INSTITUTION_NAME} · Plaid Credit Card ••3333`);
  const [bank] = await banksOnNode(company.admin);
  expect(bank.accounts.filter((account) => account.ledgerAccount !== null).map((account) => [account.name, account.ledgerAccount])).toEqual([
    ["Plaid Checking", "Assets:Bank:Checking"],
    ["Plaid Credit Card", "Liabilities:Card:Visa"]
  ]);

  await cards.getByRole("listitem", { name: "Liabilities › Card › Visa" }).getByRole("button", { name: /^Visa/ }).click();
  await expect(page).toHaveURL(/account=Liabilities%3ACard%3AVisa/);
  await page.reload();
  await expect(page.getByRole("listitem", { name: "Liabilities › Card › Visa" }).getByRole("button", { pressed: true })).toBeVisible();

  await page.getByRole("button", { name: "Edit Checking" }).click();
  await panel.getByRole("listitem", { name: "Plaid Checking ••0000" }).getByRole("button", { name: "Stop importing" }).click();
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("listitem", { name: "Assets › Bank › Checking" })).toHaveCount(0);
  expect((await banksOnNode(company.admin))[0].accounts.find((account) => account.name === "Plaid Checking")?.ledgerAccount).toBeNull();
});

test("Add to chart of accounts opens the bank's accounts in the chart and chooses them; Save starts importing", async ({ page }) => {
  const company = companyFor("bank-chart");
  const bank = await connectSandboxBank(company);
  // One already matched stays out of the list.
  await mapAccount(company, bank, "Plaid Saving", "Assets:Bank:Savings");
  await openBanking(page, company.admin);
  await page.getByRole("button", { name: "Edit Savings" }).click();
  const panel = page.getByRole("dialog", { name: `${SANDBOX_INSTITUTION_NAME} accounts` });
  await panel.getByRole("button", { name: "Add to chart of accounts" }).click();

  const list = panel.getByRole("region", { name: "Add to chart of accounts" });
  await expect(list.getByRole("listitem")).toHaveCount(bank.accounts.length - 1);
  await expect(list.getByRole("listitem", { name: "Plaid Saving ••1111" })).toHaveCount(0);
  const checking = list.getByRole("listitem", { name: "Plaid Checking ••0000" });
  await expect(checking).toContainText("Bank · Checking");
  await expect(checking).toContainText("Assets › Plaid-Checking");
  await expect(list.getByRole("listitem", { name: "Plaid Credit Card ••3333" })).toContainText("Credit Card · Credit Card");
  await expect(list.getByRole("listitem", { name: "Plaid Credit Card ••3333" })).toContainText("Liabilities › Plaid-Credit-Card");

  // Two of them, one renamed, their transactions from last year.
  for (const box of await list.getByRole("checkbox").all()) await box.uncheck();
  await list.getByRole("checkbox", { name: "Plaid Checking ••0000" }).check();
  await list.getByRole("checkbox", { name: "Plaid Credit Card ••3333" }).check();
  await checking.getByLabel("Name, Plaid Checking ••0000").fill("Operating");
  await expect(checking).toContainText("Assets › Operating");
  await panel.getByLabel("Get transactions from").selectOption("last_year");
  await panel.getByRole("button", { name: "Add 2 accounts" }).click();
  await expect(page.getByText("2 accounts added to your chart of accounts")).toBeVisible();
  await expect(list).toHaveCount(0);
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel).toHaveCount(0);

  const lastYear = `${new Date().getFullYear() - 1}-01-01`;
  const accounts = (await askBank(company.admin, "{ accounts { name openedOn metadata { key value } } }")).accounts as { name: string; openedOn: string; metadata: { key: string; value: string }[] }[];
  // The keys the app writes (gl-node adds its own, such as entered-by).
  const details = (name: string) => {
    const account = accounts.find((each) => each.name === name);
    const metadata = Object.fromEntries((account?.metadata ?? []).map((entry) => [entry.key, entry.value]));
    return [account?.openedOn, metadata["ui-type"], metadata["ui-detail-type"]];
  };
  expect(details("Assets:Operating")).toEqual([lastYear, "bank", "Checking"]);
  expect(details("Liabilities:Plaid-Credit-Card")).toEqual([lastYear, "credit-card", "Credit Card"]);
  const [connected] = await banksOnNode(company.admin);
  expect(connected.accounts.filter((account) => account.ledgerAccount !== null).map((account) => [account.name, account.ledgerAccount])).toEqual([
    ["Plaid Checking", "Assets:Operating"],
    ["Plaid Saving", "Assets:Bank:Savings"],
    ["Plaid Credit Card", "Liabilities:Plaid-Credit-Card"]
  ]);
  await expect(page.getByRole("listitem", { name: "Assets › Operating" })).toBeVisible();

  // Save started importing and the page fetched the bank (one fetch at a time: gl-node refuses a second meanwhile);
  // the bank's transactions since last year wait for the new account, a later fetch bringing them if Plaid's sandbox had none yet.
  await expect(page.getByText(new RegExp(`^\\d+ new transactions? from ${SANDBOX_INSTITUTION_NAME}$|^No transactions from ${SANDBOX_INSTITUTION_NAME} yet\\.$`))).toBeVisible({ timeout: 30_000 });
  await expect
    .poll(
      async () => {
        const waiting = ((await askBank(company.admin, "{ bankInbox(first: 1000) { transactions { ledgerAccount } } }")).bankInbox as { transactions: { ledgerAccount: string | null }[] }).transactions;
        const count = waiting.filter((transaction) => transaction.ledgerAccount === "Assets:Operating").length;
        if (count === 0) await askBank(company.admin, "mutation($item: String!) { fetchBankTransactions(itemId: $item) { added } }", { item: bank.itemId });
        return count;
      },
      { timeout: 60_000, intervals: [2_000] }
    )
    .toBeGreaterThan(0);
  await page.reload();
  await expect(page.getByRole("listitem", { name: "Assets › Operating" }).getByLabel(/^[1-9]\d* waiting$/)).toBeVisible();
});

test("Refresh accounts keeps the accounts chosen and opens the panel", async ({ page }) => {
  const company = companyFor("bank-refresh");
  const bank = await connectSandboxBank(company);
  await mapAccount(company, bank, "Plaid Saving", "Assets:Bank:Savings");
  await openBanking(page, company.admin);
  await page.getByRole("button", { name: "More link account options" }).click();
  await page.getByRole("menuitem", { name: `Refresh ${SANDBOX_INSTITUTION_NAME}'s accounts` }).click();
  const panel = page.getByRole("dialog", { name: `${SANDBOX_INSTITUTION_NAME} accounts` });
  await expect(panel.getByLabel("Import to, Plaid Saving ••1111")).toHaveValue("Assets › Bank › Savings");
  await expect(panel.getByLabel("Import to, Plaid Checking ••0000")).toHaveValue("");
});

test("Disconnect asks first, then the bank is gone", async ({ page }) => {
  const company = companyFor("bank-disconnect");
  await connectSandboxBank(company);
  await openBanking(page, company.admin);
  await page.getByRole("button", { name: "More link account options" }).click();
  await page.getByRole("menuitem", { name: `Disconnect ${SANDBOX_INSTITUTION_NAME}` }).click();
  const confirm = page.getByRole("dialog", { name: `Disconnect ${SANDBOX_INSTITUTION_NAME}?` });
  await expect(confirm).toContainText("Its accounts stop importing. What's in the books stays.");
  await confirm.getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByText(`${SANDBOX_INSTITUTION_NAME} disconnected`)).toBeVisible();
  await expect(page.getByText("Connect your bank to bring in its transactions.")).toBeVisible();
  expect(await banksOnNode(company.admin)).toEqual([]);
});

test("a key that can write but isn't an admin's sees the cards, without what only an admin may change", async ({ page }) => {
  const company = companyFor("bank-roles");
  const bank = await connectSandboxBank(company);
  await mapAccount(company, bank, "Plaid Checking", "Assets:Bank:Checking");
  for (const key of [company.writer, company.reader]) {
    const tab = await page.context().newPage();
    await openBanking(tab, key);
    await expect(tab.getByRole("listitem", { name: "Assets › Bank › Checking" })).toBeVisible();
    await expect(tab.getByRole("button", { name: "Edit Checking" })).toHaveCount(0);
    await expect(tab.getByRole("button", { name: "Link account" })).toHaveCount(0);
    await expect(tab.getByRole("button", { name: "More link account options" })).toHaveCount(0);
    await tab.close();
  }

  // Go to bank register (docs/parity/register.md): the selected card's account.
  await openBanking(page, company.reader);
  await page.getByRole("link", { name: "Go to bank register" }).click();
  await expect(page).toHaveURL(/\/app\/register\?account=Assets%3ABank%3AChecking$/);
  await expect(page.getByRole("combobox", { name: "Account" })).toHaveValue("Assets › Bank › Checking");
});

test("a bank that needs a new login says so on its cards, and Log in again opens Plaid Link", async ({ page }) => {
  const company = companyFor("bank-login");
  const bank = await connectSandboxBank(company);
  await mapAccount(company, bank, "Plaid Checking", "Assets:Bank:Checking");
  await askBank(company.admin, "mutation($item: String!) { resetSandboxLogin(itemId: $item) }", { item: bank.itemId });
  // The next sync is refused for the login, which the bank then carries (lastErrorCode).
  await askBank(company.admin, "mutation($item: String!) { syncBank(itemId: $item) { imported stoppedBy } }", { item: bank.itemId }).catch(() => undefined);
  await openBanking(page, company.admin);
  const card = page.getByRole("listitem", { name: "Assets › Bank › Checking" });
  await expect(card).toContainText(`${SANDBOX_INSTITUTION_NAME} needs you to log in again`);
  await card.getByRole("button", { name: "Log in again" }).click();
  // Plaid's script and Link come from Plaid's servers, slower when many tests reach the sandbox at once.
  await expect(page.locator('iframe[id^="plaid-link-iframe"]')).toBeVisible({ timeout: 40_000 });
});

test("a node with a webhook URL: Send bank updates to this server, then a test update", async ({ page }) => {
  test.setTimeout(90_000);
  const company = companyFor("bank-webhooks");
  const bank = await connectSandboxBank(company);
  await mapAccount(company, bank, "Plaid Checking", "Assets:Bank:Checking");
  await openBanking(page, company.admin);
  await expect(page.getByRole("listitem", { name: "Assets › Bank › Checking" })).toBeVisible();

  await page.getByRole("button", { name: "More link account options" }).click();
  await page.getByRole("menuitem", { name: "Send bank updates to this server" }).click();
  // Plaid's sandbox answers slowly when many tests reach it at once.
  await expect(page.getByText("1 bank sends its updates here")).toBeVisible({ timeout: 30_000 });

  // A sandbox bank has had the webhook since it was connected (0.6.0, docs/api-gaps.md, Shipped: 17).
  await page.getByRole("button", { name: "More link account options" }).click();
  await page.getByRole("menuitem", { name: `Send ${SANDBOX_INSTITUTION_NAME} a test update` }).click();
  await expect(page.getByText(`Plaid will send ${SANDBOX_INSTITUTION_NAME}'s update shortly`)).toBeVisible({ timeout: 30_000 });
});

test("the Import to list's + Add new opens New account as a bank, and chooses the new account", async ({ page }) => {
  const company = companyFor("bank-new-account");
  await connectSandboxBank(company);
  await openBanking(page, company.admin);
  await page.getByRole("button", { name: "Choose accounts" }).click();
  const panel = page.getByRole("dialog", { name: `${SANDBOX_INSTITUTION_NAME} accounts` });
  // The name typed in the list carries over (docs/parity/app-shell.md).
  const importTo = panel.getByLabel("Import to, Plaid Checking ••0000");
  await importTo.click();
  await importTo.fill("Platypus Checking");
  await page.getByRole("button", { name: '+ Add new "Platypus Checking"' }).click();

  const newAccount = page.getByRole("dialog", { name: "New account" });
  await expect(newAccount.getByLabel("Account type*", { exact: true })).toHaveValue("Bank");
  await expect(newAccount.getByLabel("Detail type*", { exact: true })).toHaveValue("Checking");
  await expect(newAccount.getByLabel("Account name*")).toHaveValue("Platypus Checking");
  await newAccount.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Platypus-Checking created")).toBeVisible();
  await expect(newAccount).toBeHidden();

  await expect(panel.getByLabel("Import to, Plaid Checking ••0000")).toHaveValue("Assets › Platypus-Checking");
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel).toBeHidden();
  const banks = await banksOnNode(company.admin);
  expect(banks[0].accounts.find((account) => account.name === "Plaid Checking")?.ledgerAccount).toBe("Assets:Platypus-Checking");
});
