import { expect, test, type Browser, type Page } from "@playwright/test";

import { createCompanyOnNode, readStoredCompanies, seedCompanies, uniqueLedgerName, type TestCompany } from "@tests/e2e/companies";
import { startGlNode } from "@tests/e2e/gl-node-harness";
import { APP_ORIGIN, runningGlNode } from "@tests/e2e/settings";

// Settings › Node › Companies (docs/parity/companies-screen.md): the
// companies on the open company's node, with the operator key, which the
// page holds only while it's open. Invite, join and accept run between the
// test node and a second node started here.

async function ask(url: string, apiKey: string, query: string, variables: Record<string, unknown> = {}): Promise<{ data?: Record<string, unknown>; errors?: unknown[] }> {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "X-Api-Key": apiKey }, body: JSON.stringify({ query, variables }) });
  return (await response.json()) as { data?: Record<string, unknown>; errors?: unknown[] };
}

async function nodeLedgerNames(nodeUrl: string, operatorKey: string): Promise<string[]> {
  const answer = await ask(`${nodeUrl}/node/graphql`, operatorKey, "{ ledgers { name } }");
  return (answer.data?.ledgers as { name: string }[]).map((ledger) => ledger.name);
}

async function openCompanies(page: Page, company: TestCompany): Promise<void> {
  await seedCompanies(page, [company]);
  await page.goto("/settings/users");
  await page.getByRole("navigation", { name: "Settings" }).getByRole("link", { name: "Companies" }).click();
  await expect(page).toHaveURL(/\/settings\/companies$/);
  await expect(page.getByRole("heading", { level: 1, name: "Companies" })).toBeVisible();
}

async function enterKey(page: Page, operatorKey: string): Promise<void> {
  await page.getByLabel("Operator key").fill(operatorKey);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("button", { name: "Add company" })).toBeVisible();
}

/** A company's row, by its ID (shown alone, or under its name). */
function row(page: Page, ledgerName: string) {
  return page.getByRole("row").filter({ has: page.getByRole("cell").first().getByText(ledgerName, { exact: true }) });
}

async function rowAction(page: Page, ledgerName: string, action: string): Promise<void> {
  await page.getByRole("button", { name: `Actions, ${ledgerName}` }).click();
  await page.getByRole("menuitem", { name: action }).click();
}

test("the operator key: a wrong one is refused, the right one lists the node's companies, and it isn't kept", async ({ page }) => {
  const node = runningGlNode();
  const company = await createCompanyOnNode();
  await openCompanies(page, company);
  await expect(page.getByRole("heading", { name: `Companies on ${new URL(node.url).host}` })).toBeVisible();
  await expect(page.getByText("It isn't kept: leaving this page forgets it.")).toBeVisible();

  await page.getByLabel("Operator key").fill("not-the-operator-key");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("That isn't this node's operator key.")).toBeVisible();

  await enterKey(page, node.operatorKey);
  expect(await page.getByRole("columnheader").allInnerTexts()).toEqual(["Company", "Status", "Node id", "P2P port", "Action"]);
  const cells = (await row(page, company.ledgerName).getByRole("cell").allInnerTexts()).map((text) => text.trim());
  expect(cells[1]).toBe("Served");
  expect(cells[2]).toMatch(/^[0-9a-f]{64}$/);
  expect(cells[3]).toMatch(/^\d+$/);

  const stored = await page.evaluate(() => JSON.stringify({ ...sessionStorage }) + JSON.stringify({ ...localStorage }));
  expect(stored).not.toContain(node.operatorKey);
  await page.reload();
  await expect(page.getByLabel("Operator key")).toHaveValue("");
});

test("Add company: the new company's key is shown once, works, and the company is kept beside the open one", async ({ page }) => {
  const node = runningGlNode();
  const company = await createCompanyOnNode();
  await openCompanies(page, company);
  await enterKey(page, node.operatorKey);

  const ledgerName = uniqueLedgerName("added");
  await page.getByRole("button", { name: "Add company" }).click();
  const panel = page.getByRole("dialog", { name: "Add company" });
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel.getByText("Enter your name.")).toBeVisible();
  await panel.getByLabel("Company name").fill("Olive's Books");
  // The ID fills itself from the name until it's typed.
  await expect(panel.getByLabel("Company ID")).toHaveValue("olive-s-books");
  await panel.getByLabel("Company ID").fill(ledgerName);
  await panel.getByLabel("Your name").fill("Olive Operator");
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel.getByText("Your key to Olive's Books")).toBeVisible();
  await panel.getByRole("button", { name: "Continue" }).click();
  await expect(panel).toBeHidden();
  await expect(row(page, ledgerName)).toContainText("Served");
  // The Company column: the name, and the ID under it.
  await expect(row(page, ledgerName).getByRole("cell").first()).toHaveText(`Olive's Books${ledgerName}`);

  const kept = await readStoredCompanies(page);
  const added = kept?.companies.find((stored) => stored.ledgerName === ledgerName);
  expect(added).toBeDefined();
  expect(kept?.activeIdentifier).toBe(`${company.nodeUrl}|${company.ledgerName}`);
  const people = await ask(`${node.url}/ledgers/${ledgerName}/graphql`, added?.apiKey ?? "", "{ accessList { name role } }");
  expect(people.data?.accessList).toEqual([{ name: "Olive Operator", role: "ADMIN" }]);

  // A name already on the node.
  await page.getByRole("button", { name: "Add company" }).click();
  await panel.getByLabel("Company name").fill("Another");
  await panel.getByLabel("Company ID").fill(ledgerName);
  await panel.getByLabel("Your name").fill("Olive Operator");
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel.getByText("A company with that ID already exists on this node.")).toBeVisible();
});

test("Restart says so; Remove asks first, then the company leaves the node", async ({ page }) => {
  const node = runningGlNode();
  const company = await createCompanyOnNode();
  const doomed = await createCompanyOnNode();
  await openCompanies(page, company);
  await enterKey(page, node.operatorKey);

  await rowAction(page, doomed.ledgerName, "Restart");
  await expect(page.getByText(`${doomed.ledgerName} restarted`)).toBeVisible();
  await expect(row(page, doomed.ledgerName)).toContainText("Served");

  await rowAction(page, doomed.ledgerName, "Remove");
  const confirm = page.getByRole("dialog", { name: `Remove ${doomed.ledgerName} from this node?` });
  await expect(confirm).toContainText("It stops, and its folder moves aside on the server. Its other servers keep their copy.");
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(row(page, doomed.ledgerName)).toBeVisible();

  await rowAction(page, doomed.ledgerName, "Remove");
  await confirm.getByRole("button", { name: "Remove" }).click();
  await expect(row(page, doomed.ledgerName)).toHaveCount(0);
  expect(await nodeLedgerNames(node.url, node.operatorKey)).not.toContain(doomed.ledgerName);
  await expect(row(page, company.ledgerName)).toBeVisible();
});

test("a node that keeps its node endpoint closed says companies are made on the server", async ({ page }) => {
  const node = runningGlNode();
  const company = await createCompanyOnNode();
  await page.route(`${node.url}/node/graphql`, (route) => route.abort());
  await openCompanies(page, company);
  await expect(page.getByRole("note")).toContainText("creates companies on the server, not here");
  await expect(page.getByLabel("Operator key")).toHaveCount(0);
});

async function companyPage(browser: Browser, company: TestCompany): Promise<Page> {
  const context = await browser.newContext({ baseURL: APP_ORIGIN });
  const page = await context.newPage();
  await openCompanies(page, company);
  return page;
}

test("Invite a server, Join from an invitation, Accept a reply: a company on two nodes", async ({ browser }) => {
  test.setTimeout(90_000);
  const first = runningGlNode();
  const second = await startGlNode({ allowedOrigins: [APP_ORIGIN] });
  try {
    const shared = await createCompanyOnNode();
    // The second node's own company, to open its Companies screen with.
    const secondsOwn = uniqueLedgerName("second");
    await ask(`${second.url}/node/graphql`, second.operatorKey, "mutation($name: String!) { addLedger(name: $name, newMeshPorts: \"4700-4750\") { name } }", { name: secondsOwn });
    const granted = await ask(`${second.url}/ledgers/${secondsOwn}/graphql`, second.operatorKey, 'mutation { grantAccess(name: "Second Operator", role: ADMIN) { key } }');
    const secondCompany = { nodeUrl: second.url, ledgerName: secondsOwn, key: (granted.data?.grantAccess as { key: string }).key };

    const inviting = await companyPage(browser, shared);
    await enterKey(inviting, first.operatorKey);
    await rowAction(inviting, shared.ledgerName, "Invite a server");
    const invitePanel = inviting.getByRole("dialog", { name: `Invite a server to ${shared.ledgerName}` });
    await expect(invitePanel.getByLabel("This server's address")).toHaveValue("127.0.0.1");
    await invitePanel.getByRole("button", { name: "Invite" }).click();
    const invitation = await invitePanel.getByLabel("Send this invitation to the other server's operator:").inputValue();
    expect(invitation.length).toBeGreaterThan(20);
    await invitePanel.getByRole("button", { name: "Done" }).click();

    const joining = await companyPage(browser, secondCompany);
    await enterKey(joining, second.operatorKey);
    await joining.getByRole("button", { name: "Join from an invitation" }).click();
    const joinPanel = joining.getByRole("dialog", { name: "Join from an invitation" });
    await joinPanel.getByLabel("Invitation", { exact: true }).fill(invitation);
    await expect(joinPanel.getByLabel("This server's address")).toHaveValue("127.0.0.1");
    await joinPanel.getByLabel("P2P ports").fill("4751-4800");
    await joinPanel.getByRole("button", { name: "Join" }).click();
    const reply = await joinPanel.getByLabel("Send this reply back to the inviting server's operator:").inputValue();
    await expect(joinPanel.getByText("This server now trusts:")).toBeVisible();
    await expect(joinPanel.getByText(/^[0-9a-f]{64}$/).first()).toBeVisible();
    await joinPanel.getByRole("button", { name: "Done" }).click();
    await expect(row(joining, shared.ledgerName)).toBeVisible();

    await inviting.getByRole("button", { name: "Accept a reply" }).click();
    const acceptPanel = inviting.getByRole("dialog", { name: "Accept a reply" });
    await acceptPanel.getByLabel("Reply", { exact: true }).fill(reply);
    await acceptPanel.getByRole("button", { name: "Accept" }).click();
    await expect(inviting.getByText(new RegExp(`^${shared.ledgerName}: .+ joined$`))).toBeVisible();
    await expect(acceptPanel).toBeHidden();

    expect(await nodeLedgerNames(second.url, second.operatorKey)).toContain(shared.ledgerName);
    await inviting.context().close();
    await joining.context().close();
  } finally {
    await second.stop();
  }
});
