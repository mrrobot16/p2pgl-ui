import { expect, type Page } from "@playwright/test";

import { createCompanyOnNode, grantKey, seedCompanies, test, type TestCompany } from "@tests/e2e/companies";
import { startGlNode, type RunningGlNode } from "@tests/e2e/gl-node-harness";
import { APP_ORIGIN, runningGlNode } from "@tests/e2e/settings";

// A company's other servers (gl-node 0.10.0's `meshPeers`): listed in Node
// status (docs/parity/node-status.md, Peers), named in Settings › Node ›
// Companies (docs/parity/companies-screen.md, *Name its servers*). Each
// test syncs a company between the test node and a second one it starts.

async function ask(url: string, apiKey: string, query: string, variables: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "X-Api-Key": apiKey }, body: JSON.stringify({ query, variables }) });
  const answer = (await response.json()) as { data?: Record<string, unknown>; errors?: unknown[] };
  if (!answer.data || answer.errors) throw new Error(`gl-node refused: ${JSON.stringify(answer.errors ?? answer)}`);
  return answer.data;
}

type Peer = { id: string; name: string | null; webAddress: string | null; addresses: string[]; connected: boolean };

/** The company's one peer, as the test node lists it to the operator. */
async function onlyPeer(company: TestCompany): Promise<Peer> {
  const { meshPeers } = await ask(`${company.nodeUrl}/ledgers/${company.ledgerName}/graphql`, runningGlNode().operatorKey, "{ meshPeers { id name webAddress addresses connected } }");
  const peers = meshPeers as Peer[];
  expect(peers).toHaveLength(1);
  return peers[0];
}

/** Puts the company on the second node too, by invitation, and waits until the two are connected. */
async function shareCompany(company: TestCompany, second: RunningGlNode, ports: string): Promise<void> {
  const first = runningGlNode();
  const { inviteLedger } = await ask(`${first.url}/node/graphql`, first.operatorKey, 'mutation($name: String!) { inviteLedger(name: $name, address: "127.0.0.1") }', { name: company.ledgerName });
  const { joinLedger } = await ask(
    `${second.url}/node/graphql`,
    second.operatorKey,
    'mutation($invitation: String!, $ports: String!) { joinLedger(invitation: $invitation, address: "127.0.0.1", newMeshPorts: $ports) { reply } }',
    { invitation: inviteLedger, ports }
  );
  await ask(`${first.url}/node/graphql`, first.operatorKey, "mutation($reply: String!) { acceptLedger(reply: $reply) { address } }", { reply: (joinLedger as { reply: string }).reply });
  await expect.poll(async () => (await onlyPeer(company)).connected, { timeout: 45_000 }).toBe(true);
}

function shortened(identifier: string): string {
  return `${identifier.slice(0, 6)}…${identifier.slice(-4)}`;
}

async function openStatus(page: Page, company: TestCompany): Promise<void> {
  await seedCompanies(page, [company]);
  await page.goto("/settings/node");
  await expect(page.getByRole("region", { name: "Peers" }).getByRole("table")).toBeVisible();
}

function peerCells(page: Page) {
  return page.getByRole("region", { name: "Peers" }).getByRole("cell");
}

const HINT = "This node's operator can name peers in Settings › Node › Companies.";

test("Name its servers: a refused address keeps the panel open, then the name and address show in Node status, by key", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const second = await startGlNode({ allowedOrigins: [APP_ORIGIN] });
  try {
    const company = await createCompanyOnNode();
    const reader = await grantKey(company, "READ");
    await shareCompany(company, second, "4801-4850");
    const peer = await onlyPeer(company);

    // Not named yet: an admin's key is told where names are given.
    const requests: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().includes("/ledgers/")) requests.push(request.postData() ?? "");
    });
    await openStatus(page, company);
    await expect(page.getByText(HINT)).toBeVisible();
    await expect(page.getByRole("region", { name: "This node" })).toContainText("Peers connected1 of 1");
    expect(await page.getByRole("region", { name: "Peers" }).getByRole("columnheader").allInnerTexts()).toEqual(["Peer", "Status", "Last heard from", "Address"]);
    await expect(peerCells(page).nth(0)).toHaveText(shortened(peer.id));
    await expect(peerCells(page).nth(0)).toHaveAttribute("title", peer.id);
    await expect(peerCells(page).nth(1)).toHaveText("Connected");
    await expect(peerCells(page).nth(2)).toHaveText(/^\d{2}\/\d{2}\/\d{4}, \d{1,2}:\d{2} [AP]M$/);
    expect(peer.addresses.length).toBeGreaterThan(0);
    await expect(peerCells(page).nth(3)).toHaveText(peer.addresses.join(""));
    expect(requests.filter((body) => body.includes("meshPeers"))).toHaveLength(1);

    await page.goto("/settings/companies");
    await page.getByLabel("Operator key").fill(runningGlNode().operatorKey);
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: `Actions, ${company.ledgerName}` }).click();
    await page.getByRole("menuitem", { name: "Name its servers" }).click();
    const panel = page.getByRole("dialog", { name: `Name the servers of ${company.ledgerName}` });
    const server = panel.getByRole("group", { name: shortened(peer.id) });
    await expect(server).toContainText("Connected");
    await expect(server).toContainText(peer.addresses[0]);
    await expect(panel.getByRole("button", { name: "Save" })).toBeDisabled();

    // gl-node takes an address with nothing after the host; its words show under the server.
    await server.getByLabel("Name").fill("Boston office");
    await server.getByLabel("Web address").fill("https://boston.example.com/books");
    await panel.getByRole("button", { name: "Save" }).click();
    await expect(server.getByRole("alert")).not.toBeEmpty();
    await expect(server.getByLabel("Name")).toHaveValue("Boston office");
    expect((await onlyPeer(company)).name).toBeNull();

    await server.getByLabel("Web address").fill("https://boston.example.com/");
    await server.getByLabel("Web address").press("Enter");
    await expect(page.getByText("Servers named")).toBeVisible();
    await expect(panel).toBeHidden();
    expect(await onlyPeer(company)).toMatchObject({ name: "Boston office", webAddress: "https://boston.example.com" });

    await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: APP_ORIGIN });
    await page.goto("/settings/node");
    await expect(peerCells(page).nth(0)).toHaveText(`Boston office${shortened(peer.id)}`);
    await expect(peerCells(page).nth(3)).toContainText(peer.addresses[0]);
    await expect(page.getByText(HINT)).toHaveCount(0);
    await page.getByRole("button", { name: "Copy https://boston.example.com" }).click();
    await expect(peerCells(page).nth(3).getByRole("status")).toHaveText("Copied");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("https://boston.example.com");

    // A key that only reads: the web address, never the network one.
    const readingContext = await browser.newContext({ baseURL: APP_ORIGIN });
    const reading = await readingContext.newPage();
    await openStatus(reading, reader);
    await expect(peerCells(reading).nth(3)).toContainText("https://boston.example.com");
    await expect(peerCells(reading).nth(3)).not.toContainText(peer.addresses[0]);

    // Emptied boxes clear both; a key that only reads isn't sent to the operator.
    await page.goto("/settings/companies");
    await page.getByLabel("Operator key").fill(runningGlNode().operatorKey);
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: `Actions, ${company.ledgerName}` }).click();
    await page.getByRole("menuitem", { name: "Name its servers" }).click();
    await expect(server.getByLabel("Name")).toHaveValue("Boston office");
    await server.getByLabel("Name").fill("");
    await server.getByLabel("Web address").fill("");
    await panel.getByRole("button", { name: "Save" }).click();
    await expect(panel).toBeHidden();
    expect(await onlyPeer(company)).toMatchObject({ name: null, webAddress: null });
    await reading.reload();
    await expect(peerCells(reading).nth(0)).toHaveText(shortened(peer.id));
    await expect(peerCells(reading).nth(3)).toHaveText("—");
    await expect(reading.getByText(HINT)).toHaveCount(0);
    await readingContext.close();
  } finally {
    await second.stop();
  }
});

test("a server that stops reads Not connected; after a restart here, not heard from since", async ({ page }) => {
  test.setTimeout(150_000);
  const second = await startGlNode({ allowedOrigins: [APP_ORIGIN] });
  try {
    const company = await createCompanyOnNode();
    await shareCompany(company, second, "4851-4900");
    await second.stop();
    await expect.poll(async () => (await onlyPeer(company)).connected, { timeout: 60_000 }).toBe(false);
    await openStatus(page, company);
    await expect(page.getByRole("region", { name: "This node" })).toContainText("Peers connected0 of 1");
    await expect(peerCells(page).nth(1)).toHaveText("Not connected");
    await expect(peerCells(page).nth(2)).toHaveText(/^\d{2}\/\d{2}\/\d{4}, /);

    const first = runningGlNode();
    await ask(`${first.url}/node/graphql`, first.operatorKey, "mutation($name: String!) { restartLedger(name: $name) { served } }", { name: company.ledgerName });
    await page.reload();
    await expect(peerCells(page).nth(2)).toHaveText("Not since the last restart");
  } finally {
    await second.stop();
  }
});

test("Name its servers: a company on this server only has none to name", async ({ page }) => {
  const company = await createCompanyOnNode();
  await seedCompanies(page, [company]);
  await page.goto("/settings/companies");
  await page.getByLabel("Operator key").fill(runningGlNode().operatorKey);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: `Actions, ${company.ledgerName}` }).click();
  await page.getByRole("menuitem", { name: "Name its servers" }).click();
  const panel = page.getByRole("dialog", { name: `Name the servers of ${company.ledgerName}` });
  await expect(panel.getByText("This company has no other servers.")).toBeVisible();
  await panel.getByRole("button", { name: "Done" }).click();
  await expect(panel).toBeHidden();
});
