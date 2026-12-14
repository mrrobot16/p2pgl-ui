import { randomBytes } from "node:crypto";
import { test as base, type Page } from "@playwright/test";

import { runningGlNode } from "@tests/e2e/settings";

/** What a test needs to reach one company on the test node. */
export type TestCompany = { nodeUrl: string; ledgerName: string; key: string };

/** A ledger name no other test uses: 1 to 40 of a-z, 0-9 and -. */
export function uniqueLedgerName(prefix = "e2e"): string {
  return `${prefix}-${randomBytes(5).toString("hex")}`;
}

async function graphql(url: string, apiKey: string, query: string, variables: Record<string, unknown>): Promise<Record<string, unknown>> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": apiKey },
    body: JSON.stringify({ query, variables })
  });
  const body = (await response.json()) as { data?: Record<string, unknown>; errors?: unknown[] };
  if (!response.ok || body.errors) throw new Error(`gl-node refused (${response.status}): ${JSON.stringify(body.errors ?? body)}`);
  return body.data ?? {};
}

/**
 * The companies made while a test runs, removed from the node when it
 * ends; null between tests.
 */
let madeDuringTest: string[] | null = null;

/**
 * The companies this worker made between tests (a file's `beforeAll`),
 * shared by that file's tests: removed once the worker moves on to another
 * file, or ends.
 */
const madeBetweenTests: string[] = [];

/**
 * Creates a company on the test node the way the app does (addLedger in a
 * mesh of its own, then grantAccess with the operator key), straight from
 * the test, and returns a person's key for it.
 */
export async function createCompanyOnNode(options: { ledgerName?: string; personName?: string; role?: "READ" | "WRITE" | "ADMIN" } = {}): Promise<TestCompany> {
  const node = runningGlNode();
  const ledgerName = options.ledgerName ?? uniqueLedgerName();
  await graphql(`${node.url}/node/graphql`, node.operatorKey, "mutation($name: String!, $ports: String) { addLedger(name: $name, newMeshPorts: $ports) { name served } }", {
    name: ledgerName,
    ports: "4433-4532"
  });
  const granted = await graphql(
    `${node.url}/ledgers/${ledgerName}/graphql`,
    node.operatorKey,
    "mutation($name: String!, $role: AccessRole!) { grantAccess(name: $name, role: $role) { key } }",
    { name: options.personName ?? "E2E Person", role: options.role ?? "ADMIN" }
  );
  const key = (granted.grantAccess as { key: string }).key;
  (madeDuringTest ?? madeBetweenTests).push(ledgerName);
  return { nodeUrl: node.url, ledgerName, key };
}

type StoredKeyHolder = { role: string; userId: string | null; name: string | null; expires: string | null; allowedFields: string[]; label: string | null; fiscalYearStart: string | null };

/** What `me` says of a company's key, as sign-in keeps it; none when it's refused (the app asks again, and says why). */
export async function askKeyHolder(company: TestCompany): Promise<StoredKeyHolder | null> {
  try {
    const answer = await graphql(
      `${company.nodeUrl}/ledgers/${company.ledgerName}/graphql`,
      company.key,
      "{ me { role userId name expires allowedFields label fiscalYearStart } }",
      {}
    );
    const me = answer.me as Record<string, unknown>;
    return {
      role: me.role as string,
      userId: (me.userId as string | null) ?? null,
      name: (me.name as string | null) ?? null,
      expires: (me.expires as string | null) ?? null,
      allowedFields: me.allowedFields as string[],
      label: (me.label as string | null) ?? null,
      fiscalYearStart: (me.fiscalYearStart as string | null) ?? null
    };
  } catch {
    return null;
  }
}

/** Another person's key of a role on a company of the test node, granted with the operator key. */
export async function grantKey(company: TestCompany, role: "READ" | "WRITE" | "ADMIN", personName = `E2E ${role}`): Promise<TestCompany> {
  const node = runningGlNode();
  const granted = await graphql(`${company.nodeUrl}/ledgers/${company.ledgerName}/graphql`, node.operatorKey, "mutation($name: String!, $role: AccessRole!) { grantAccess(name: $name, role: $role) { key } }", {
    name: personName,
    role
  });
  return { ...company, key: (granted.grantAccess as { key: string }).key };
}

/** The value the app keeps in sessionStorage for these companies, the first one active, each with what `me` said. */
async function storedState(companies: TestCompany[]) {
  const stored = await Promise.all(
    companies.map(async (company) => {
      const keyHolder = await askKeyHolder(company);
      return {
        identifier: `${company.nodeUrl}|${company.ledgerName}`,
        nodeUrl: company.nodeUrl,
        ledgerName: company.ledgerName,
        apiKey: company.key,
        // As sign-in keeps it: the company's name, or its ID until one is set.
        label: keyHolder?.label ?? company.ledgerName,
        keyHolder
      };
    })
  );
  return { companies: stored, activeIdentifier: stored[0]?.identifier ?? null };
}

/**
 * Starts the page signed in to these companies (the first active), as if
 * the person had signed in. Seeded once per tab, so signing out or
 * switching later in the test is not undone on the next load.
 */
export async function seedCompanies(page: Page, companies: TestCompany[]): Promise<void> {
  await page.addInitScript((state) => {
    if (window.sessionStorage.getItem("e2e:seeded")) return;
    window.sessionStorage.setItem("openledger:companies", JSON.stringify(state));
    window.sessionStorage.setItem("e2e:seeded", "1");
  }, await storedState(companies));
}

/** The companies the app has in this tab's sessionStorage. */
export async function readStoredCompanies(page: Page): Promise<{ companies: Array<{ ledgerName: string; apiKey: string }>; activeIdentifier: string | null } | null> {
  return page.evaluate(() => {
    const raw = window.sessionStorage.getItem("openledger:companies");
    return raw ? JSON.parse(raw) : null;
  });
}

/** Takes a company off the test node; one already gone (a test removed it) is fine. */
async function removeCompanyFromNode(ledgerName: string): Promise<void> {
  const node = runningGlNode();
  const response = await fetch(`${node.url}/node/graphql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": node.operatorKey },
    body: JSON.stringify({ query: "mutation($name: String!) { removeLedger(name: $name) { name } }", variables: { name: ledgerName } })
  });
  const body = (await response.json()) as { errors?: { extensions?: { code?: string } }[] };
  const refusals = (body.errors ?? []).filter((error) => error.extensions?.code !== "NO_SUCH_LEDGER");
  if (!response.ok || refusals.length > 0) throw new Error(`gl-node didn't remove ${ledgerName} (${response.status}): ${JSON.stringify(body.errors ?? body)}`);
}

/** Removes these companies from the node, and from the ones made between tests. */
async function removeCompanies(ledgerNames: string[]): Promise<void> {
  for (const ledgerName of ledgerNames) {
    await removeCompanyFromNode(ledgerName);
    const index = madeBetweenTests.indexOf(ledgerName);
    if (index >= 0) madeBetweenTests.splice(index, 1);
  }
}

/** The file of the last test this worker ran, and the shared companies there were when it ended. */
let lastTest: { file: string; shared: string[] } | null = null;

/**
 * Playwright's `test`, removing the companies the tests made from the node
 * once they're done with them: gl-node serves at most 100 (its
 * `maxLedgers`, which can't go higher), and the suite makes more than
 * that. A company made in a test goes when the test ends; one made in
 * `beforeAll` (Playwright runs it before a test's fixtures) when the
 * worker moves on to another file, since a worker that comes back to a
 * file runs its `beforeAll` again, or when the worker ends. Every spec
 * takes `test` from here (`scripts/e2e-test-import.test.ts` checks it).
 */
export const test = base.extend<{ removeCompaniesMade: void }, { removeSharedCompanies: void }>({
  removeCompaniesMade: [
    async ({}, use, testInfo) => {
      if (lastTest && lastTest.file !== testInfo.file) await removeCompanies(lastTest.shared);
      const made: string[] = [];
      madeDuringTest = made;
      await use();
      madeDuringTest = null;
      await removeCompanies(made);
      lastTest = { file: testInfo.file, shared: [...madeBetweenTests] };
    },
    { auto: true }
  ],
  removeSharedCompanies: [
    async ({}, use) => {
      await use();
      await removeCompanies([...madeBetweenTests]);
    },
    { auto: true, scope: "worker" }
  ]
});
