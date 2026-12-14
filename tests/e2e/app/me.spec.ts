import { expect, type Page } from "@playwright/test";

import { SANDBOX_INSTITUTION_NAME, askBank, bankCompany } from "@tests/e2e/bank-companies";
import { createCompanyOnNode, grantKey, readStoredCompanies, seedCompanies, test, type TestCompany } from "@tests/e2e/companies";
import { seededCompany } from "@tests/e2e/seeded-books";
import { runningGlNode } from "@tests/e2e/settings";

// Who the key is (`me`, docs/parity/me.md): kept from sign-in, asked again
// after switching; the account menu; what a key may not run is left out;
// your own row on Manage users; the bank sandbox tools.

function meRequests(page: Page): string[] {
  const asked: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && (request.postData() ?? "").includes("query Me")) asked.push(request.url());
  });
  return asked;
}

async function accountMenu(page: Page) {
  await page.getByRole("button", { name: "Account", exact: true }).click();
  return page.getByRole("menu");
}

test("sign-in keeps what me says: the account menu names the person, their role and how long the key works", async ({ page }) => {
  const company = await createCompanyOnNode({ personName: "Olive Operator" });
  const asked = meRequests(page);
  await page.goto("/sign-in");
  await page.getByLabel("Node URL").fill(company.nodeUrl);
  await page.getByLabel("Company ID").fill(company.ledgerName);
  await page.getByLabel("Key").fill(company.key);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("button", { name: "Account", exact: true })).toContainText("Olive Operator");
  await expect(page.getByRole("button", { name: "Account", exact: true })).toContainText("OO");
  const menu = await accountMenu(page);
  await expect(menu).toContainText("Olive Operator");
  await expect(menu).toContainText("Admin");
  await expect(menu).not.toContainText("Key works until");

  // Opening screens doesn't ask again.
  await page.goto("/app/transactions");
  await expect(page.getByRole("heading", { level: 1, name: "Transactions" })).toBeVisible();
  expect(asked).toHaveLength(1);
});

test("a key with an expiry says until when; the operator key is the Operator", async ({ page }) => {
  const owner = await createCompanyOnNode();
  const node = runningGlNode();
  const granted = await fetch(`${owner.nodeUrl}/ledgers/${owner.ledgerName}/graphql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": node.operatorKey },
    body: JSON.stringify({ query: 'mutation { grantAccess(name: "Rae Reader", role: READ, expires: "2099-12-31") { key } }' })
  });
  const readerKey = ((await granted.json()) as { data: { grantAccess: { key: string } } }).data.grantAccess.key;
  await seedCompanies(page, [{ ...owner, key: readerKey }]);
  await page.goto("/app/transactions");
  const menu = await accountMenu(page);
  await expect(menu).toContainText("Rae Reader");
  await expect(menu).toContainText("Read only");
  await expect(menu).toContainText("Key works until Dec 31, 2099");

  const operatorTab = await page.context().newPage();
  await seedCompanies(operatorTab, [{ ...owner, key: node.operatorKey }]);
  await operatorTab.goto("/app/transactions");
  await expect(operatorTab.getByRole("button", { name: "Account", exact: true })).toContainText("Operator");
  const operatorMenu = await accountMenu(operatorTab);
  await expect(operatorMenu).toContainText("Operator");
  await expect(operatorMenu).not.toContainText("Key works until");
});

test("switching companies asks me again, and a key refused since says so with Sign out", async ({ page }) => {
  const first = await createCompanyOnNode({ personName: "Ana Admin" });
  const second = await createCompanyOnNode({ personName: "Bea Bookkeeper", role: "WRITE" });
  await seedCompanies(page, [first, second]);
  await page.goto("/app/transactions");
  await expect(page.getByRole("button", { name: "Account", exact: true })).toContainText("Ana Admin");
  const asked = meRequests(page);

  await page.locator("header.top-header").getByRole("button", { name: /./ }).first().click();
  await Promise.all([page.waitForEvent("load"), page.getByRole("menu", { name: "Companies" }).getByRole("menuitemradio", { name: second.ledgerName }).click()]);
  await expect(page.getByRole("button", { name: "Account", exact: true })).toContainText("Bea Bookkeeper");
  expect(asked).toHaveLength(1);

  // Back to the first, whose key an admin has since replaced: me is refused.
  const node = runningGlNode();
  const people = await fetch(`${first.nodeUrl}/ledgers/${first.ledgerName}/graphql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": node.operatorKey },
    body: JSON.stringify({ query: "{ accessList { userId name } }" })
  });
  const ana = ((await people.json()) as { data: { accessList: { userId: string; name: string }[] } }).data.accessList.find((person) => person.name === "Ana Admin");
  await fetch(`${first.nodeUrl}/ledgers/${first.ledgerName}/graphql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": node.operatorKey },
    body: JSON.stringify({ query: "mutation($id: String!) { revokeAccess(userId: $id) }", variables: { id: ana?.userId } })
  });
  await page.locator("header.top-header").getByRole("button", { name: /./ }).first().click();
  await Promise.all([page.waitForEvent("load"), page.getByRole("menu", { name: "Companies" }).getByRole("menuitemradio", { name: first.ledgerName }).click()]);
  await expect(page.getByText("That key isn't accepted for this company.")).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("a read key sees what it may: no Manage users, and Settings opens Company", async ({ page }) => {
  // A read key on the seeded books: no company of its own (the node serves at most 100).
  const company = await grantKey(seededCompany("small"), "READ", "E2E Me reader");
  await seedCompanies(page, [company]);
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/settings\/company$/);
  const settings = page.getByRole("navigation", { name: "Settings" });
  await expect(settings.getByRole("link")).toHaveText(["Company", "Node status", "Companies"]);
  // A read key may still check the books (`verify` is a read).
  await settings.getByRole("link", { name: "Node status" }).click();
  await expect(page.getByRole("button", { name: "Check the books" })).toBeVisible();
});

test("your own row: marked, and removing your own access forgets the company here", async ({ page }) => {
  const mine = await createCompanyOnNode({ personName: "Olive Operator" });
  const other = await createCompanyOnNode({ personName: "Olive Operator" });
  await grantKey(mine, "WRITE", "Carl Clerk");
  await seedCompanies(page, [mine, other]);
  await page.goto("/settings/users");
  await expect(page.getByRole("cell", { name: "Olive Operator (you)", exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Carl Clerk", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Edit Olive Operator" }).click();
  await page.getByRole("menuitem", { name: "Remove access" }).click();
  const confirm = page.getByRole("dialog", { name: "Remove your own access?" });
  await expect(confirm).toContainText("Your key stops working on every server of this company, and this browser forgets the company.");
  await confirm.getByRole("button", { name: "Remove my access" }).click();

  // The next company opens.
  await expect(page.locator("header.top-header").getByRole("button", { name: /./ }).first()).toHaveText(other.ledgerName);
  const stored = await readStoredCompanies(page);
  expect(stored?.companies.map((company) => company.ledgerName)).toEqual([other.ledgerName]);
  const refused = await fetch(`${mine.nodeUrl}/ledgers/${mine.ledgerName}/graphql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": mine.key },
    body: JSON.stringify({ query: "{ me { name } }" })
  });
  expect(refused.status).toBe(401);
});

test("your own new key replaces the one this browser keeps", async ({ page }) => {
  const company: TestCompany = await createCompanyOnNode({ personName: "Olive Operator" });
  await seedCompanies(page, [company]);
  await page.goto("/settings/users");
  await page.getByRole("button", { name: "Edit Olive Operator" }).click();
  await page.getByRole("menuitem", { name: "New key" }).click();
  await page.getByRole("dialog", { name: "Give Olive Operator a new key?" }).getByRole("button", { name: "Give a new key" }).click();
  const panel = page.getByRole("dialog", { name: "Olive Operator's key" });
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: "Done" }).click();

  // The page goes on working with the new key, and the old one is refused.
  await expect(page.getByRole("cell", { name: "Olive Operator (you)", exact: true })).toBeVisible();
  const stored = await readStoredCompanies(page);
  expect(stored?.companies[0].apiKey).not.toBe(company.key);
  const old = await fetch(`${company.nodeUrl}/ledgers/${company.ledgerName}/graphql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": company.key },
    body: JSON.stringify({ query: "{ me { name } }" })
  });
  expect(old.status).toBe(401);
});

test("the sandbox tools: connect a test bank, make it ask to log in", async ({ page }) => {
  test.setTimeout(90_000);
  const company = bankCompany("bank-sandbox");
  test.skip(company === null, "needs Plaid's sandbox credentials (E2E_PLAID_CLIENT_ID, E2E_PLAID_SECRET)");
  if (!company) return;
  await seedCompanies(page, [company.admin]);
  await page.goto("/app/banking");
  await expect(page.getByText("Connect your bank to bring in its transactions.")).toBeVisible();
  // Webhooks aren't offered: the test node has no webhook URL.
  await page.getByRole("button", { name: "More link account options" }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Connect a test bank"]);
  await page.getByRole("menuitem", { name: "Connect a test bank" }).click();
  await expect(page.getByText(`${SANDBOX_INSTITUTION_NAME} connected`)).toBeVisible({ timeout: 30_000 });
  const panel = page.getByRole("dialog", { name: `${SANDBOX_INSTITUTION_NAME} accounts` });
  const field = panel.getByLabel(/^Import to, Plaid Checking/);
  await field.click();
  await field.fill("Checking");
  await page.getByRole("listbox").getByRole("option", { name: "Assets › Bank › Checking" }).click();
  await panel.getByRole("button", { name: "Save" }).click();
  const card = page.getByRole("listitem", { name: "Assets › Bank › Checking" });
  await expect(card).toBeVisible();

  // No test update: Plaid refuses one to a bank without a webhook URL, and the test node has none.
  await page.getByRole("button", { name: "More link account options" }).click();
  await expect(page.getByRole("menuitem", { name: `Send ${SANDBOX_INSTITUTION_NAME} a test update` })).toHaveCount(0);
  await page.getByRole("menuitem", { name: `Make ${SANDBOX_INSTITUTION_NAME} ask to log in again` }).click();
  // Plaid's sandbox answers slowly when many tests reach it at once.
  await expect(page.getByText(`${SANDBOX_INSTITUTION_NAME} will ask to log in at its next update`)).toBeVisible({ timeout: 30_000 });
  // Its next sync is refused for the login, which the card then shows.
  const banks = (await askBank(company.admin, "{ connectedBanks { itemId } }")).connectedBanks as { itemId: string }[];
  await askBank(company.admin, "mutation($item: String!) { syncBank(itemId: $item) { imported } }", { item: banks[0].itemId }).catch(() => undefined);
  await page.reload();
  await expect(card).toContainText(`${SANDBOX_INSTITUTION_NAME} needs you to log in again`);
});
