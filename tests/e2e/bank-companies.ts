import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { createCompanyOnNode, type TestCompany } from "@tests/e2e/companies";
import type { PlaidSandboxCredentials } from "@tests/e2e/gl-node-harness";
import { runningGlNode } from "@tests/e2e/settings";

/**
 * Companies with Plaid turned on, for the bank tests: one per test that
 * changes its banks, so tests running side by side never meet. Each has an
 * admin key (banks are an admin's) and a write key (to see the refusal),
 * and a few accounts to import to. Made only when Plaid's sandbox
 * credentials are in `.env` (`E2E_PLAID_CLIENT_ID`, `E2E_PLAID_SECRET`);
 * without them the bank tests are skipped and say so.
 */

export const BANK_COMPANY_NAMES = [
  "bank-empty",
  "bank-choose",
  "bank-refresh",
  "bank-disconnect",
  "bank-roles",
  "bank-login",
  "bank-sandbox",
  "bank-webhooks",
  "bank-new-account",
  "inbox-post",
  "inbox-bulk",
  "inbox-update",
  "inbox-roles",
  "inbox-excluded",
  "bank-chart",
  "inbox-not-open",
  "inbox-order",
  "inbox-after-save",
  "inbox-open-earlier",
  "inbox-add-new",
  "inbox-any-account",
  "inbox-clear",
  "inbox-remembered",
  "inbox-split",
  "inbox-split-late",
  "register-entry",
  "home-banks",
  "entry-delete"
] as const;
export type BankCompanyName = (typeof BANK_COMPANY_NAMES)[number];
export type BankTestCompany = { admin: TestCompany; writer: TestCompany; reader: TestCompany };

/** How the global setup hands the bank companies to the test workers. */
export const BANK_COMPANIES_VARIABLE = "E2E_BANK_COMPANIES";

/** Plaid's sandbox test bank, "First Platypus Bank" (gl-node's `connectSandboxBank` default). */
export const SANDBOX_INSTITUTION_NAME = "First Platypus Bank";

/** The accounts a bank company opens: where its bank's accounts import to, and gl-node's default suspense account. */
export const BANK_BOOKS = `
2026-01-01 open Assets:Bank:Checking USD
2026-01-01 open Assets:Bank:Savings USD
2026-01-01 open Liabilities:Card:Visa USD
2026-01-01 open Expenses:Uncategorized USD
2026-01-01 open Expenses:Office USD
2026-01-01 open Expenses:Meals USD
2026-01-01 open Income:Sales USD
`;

/** Plaid's sandbox credentials from `.env`, or null when they aren't there. */
export function plaidSandboxCredentials(): PlaidSandboxCredentials | null {
  const clientId = process.env.E2E_PLAID_CLIENT_ID?.trim() ?? "";
  const secret = process.env.E2E_PLAID_SECRET?.trim() ?? "";
  return clientId !== "" && secret !== "" ? { clientId, secret } : null;
}

/** Creates the bank companies on the running node (Plaid is turned on later, while it is stopped). */
export async function createBankCompanies(): Promise<Record<BankCompanyName, BankTestCompany>> {
  const companies = {} as Record<BankCompanyName, BankTestCompany>;
  for (const name of BANK_COMPANY_NAMES) {
    const admin = await createCompanyOnNode({ ledgerName: name, role: "ADMIN", personName: "Bank Admin" });
    const writer = await grantAnother(admin, "Bank Writer", "WRITE");
    const reader = await grantAnother(admin, "Bank Reader", "READ");
    companies[name] = { admin, writer, reader };
  }
  return companies;
}

async function grantAnother(company: TestCompany, personName: string, role: "READ" | "WRITE" | "ADMIN"): Promise<TestCompany> {
  const node = runningGlNode();
  const response = await fetch(`${company.nodeUrl}/ledgers/${company.ledgerName}/graphql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": node.operatorKey },
    body: JSON.stringify({ query: "mutation($name: String!, $role: AccessRole!) { grantAccess(name: $name, role: $role) { key } }", variables: { name: personName, role } })
  });
  const body = (await response.json()) as { data?: { grantAccess: { key: string } }; errors?: unknown };
  if (!body.data) throw new Error(`gl-node refused a second key: ${JSON.stringify(body.errors)}`);
  return { ...company, key: body.data.grantAccess.key };
}

/**
 * Where the webhook company's banks send Plaid's webhooks: an address nobody
 * serves, which Plaid's sandbox accepts (tried 2026-11-30 and 2026-12-01,
 * docs/api-gaps.md, Shipped in 0.6.0: 17), so the webhook items can be tested.
 */
export const TEST_WEBHOOK_URL = "https://plaid-webhook-probe.invalid/plaid/webhook";

/** The company whose Plaid has a webhook URL; the others have none. */
export const WEBHOOK_COMPANY: BankCompanyName = "bank-webhooks";

/** Turns Plaid on, in the sandbox, in a company's `ledger.json` (gl-node must be stopped; it reads it at start). */
export async function enablePlaid(dataDirectory: string, ledgerName: string): Promise<void> {
  const path = join(dataDirectory, "ledgers", ledgerName, "ledger.json");
  const settings = JSON.parse(await readFile(path, "utf8")) as Record<string, unknown>;
  settings.plaid = { enabled: true, environment: "sandbox", ...(ledgerName === WEBHOOK_COMPANY ? { webhookUrl: TEST_WEBHOOK_URL } : {}) };
  await writeFile(path, JSON.stringify(settings, null, 2), { mode: 0o600 });
}

/** A bank company the global setup made; null when Plaid's credentials weren't there. */
export function bankCompany(name: BankCompanyName): BankTestCompany | null {
  const raw = process.env[BANK_COMPANIES_VARIABLE];
  return raw ? (JSON.parse(raw) as Record<BankCompanyName, BankTestCompany>)[name] : null;
}

/** Asks gl-node directly, as a test's setup does (connecting a sandbox bank, reading what the app did). */
export async function askBank(company: TestCompany, query: string, variables: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  const response = await fetch(`${company.nodeUrl}/ledgers/${company.ledgerName}/graphql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": company.key },
    body: JSON.stringify({ query, variables })
  });
  const body = (await response.json()) as { data?: Record<string, unknown>; errors?: unknown[] };
  if (body.errors) throw new Error(`gl-node refused: ${JSON.stringify(body.errors)}`);
  return body.data ?? {};
}

/** The sandbox bank, connected by the test (gl-node's `connectSandboxBank`), with its accounts. */
export type SandboxBank = { itemId: string; accounts: { accountId: string; name: string; ledgerAccount: string | null }[] };

export async function connectSandboxBank(company: BankTestCompany): Promise<SandboxBank> {
  return (await askBank(company.admin, "mutation { connectSandboxBank { itemId accounts { accountId name ledgerAccount } } }")).connectSandboxBank as SandboxBank;
}

/** Maps one of the sandbox bank's accounts (by Plaid's name) to a ledger account. */
export async function mapSandboxAccount(company: BankTestCompany, bank: SandboxBank, name: string, ledgerAccount: string): Promise<void> {
  const account = bank.accounts.find((each) => each.name === name);
  if (!account) throw new Error(`No sandbox account ${name}`);
  await askBank(company.admin, "mutation($item: String!, $account: String!, $ledger: String!) { mapBankAccount(itemId: $item, accountId: $account, ledgerAccount: $ledger) { itemId } }", {
    item: bank.itemId,
    account: account.accountId,
    ledger: ledgerAccount
  });
}

/**
 * Fetches the sandbox bank's transactions into the inbox, asking again
 * until Plaid has them: a new sandbox bank has none for a few seconds.
 * Resolves with how many came in.
 */
export async function fillInbox(company: BankTestCompany, bank: SandboxBank): Promise<number> {
  for (let attempt = 0; attempt < 15; attempt += 1) {
    const fetched = (await askBank(company.admin, "mutation($item: String!) { fetchBankTransactions(itemId: $item) { added } }", { item: bank.itemId })).fetchBankTransactions as { added: number };
    if (fetched.added > 0) return fetched.added;
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 2000));
  }
  throw new Error("Plaid's sandbox brought no transactions in 30 seconds.");
}
