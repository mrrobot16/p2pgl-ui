import type { ChartRow } from "@/lib/accounts/chart-rows";
import { readCompanyState } from "@/lib/companies/company-store";

/**
 * *Jump to Last* (docs/parity/chart-of-accounts.md, *Breadcrumb row*): the
 * account last opened (*View register*, *Run report*), edited or created,
 * kept in this tab, one per company.
 */
export const LAST_ACCOUNT_STORAGE_KEY = "newgl:last-account";

/** Per company, the full name of its last account. */
export type LastAccounts = Readonly<Record<string, string>>;

/** `stored` with `name` as `company`'s last account. */
export function withLastAccount(stored: LastAccounts, company: string, name: string): LastAccounts {
  return { ...stored, [company]: name };
}

/** The stored value, read back: anything that isn't a company-to-name map counts as none. */
export function parseLastAccounts(text: string | null): LastAccounts {
  try {
    const parsed: unknown = JSON.parse(text ?? "{}");
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  } catch {
    return {};
  }
}

/**
 * Where `name`'s row sits: the rows it's under (the outermost first), to
 * open any that are collapsed. Null when no row in `rows` is that account.
 */
export function rowsAbove(rows: readonly ChartRow[], name: string): ChartRow[] | null {
  const above: ChartRow[] = [];
  for (const row of rows) {
    above.length = row.depth;
    if (row.account !== null && row.name === name) return [...above];
    above.push(row);
  }
  return null;
}

function activeIdentifier(): string | null {
  return readCompanyState(window.sessionStorage).activeIdentifier;
}

/** Makes `name` the active company's last account, in this tab. */
export function rememberLastAccount(name: string): void {
  const company = activeIdentifier();
  if (company === null) return;
  try {
    const stored = parseLastAccounts(window.sessionStorage.getItem(LAST_ACCOUNT_STORAGE_KEY));
    window.sessionStorage.setItem(LAST_ACCOUNT_STORAGE_KEY, JSON.stringify(withLastAccount(stored, company, name)));
  } catch {
    // Storage refused (full, or turned off): Jump to Last finds none.
  }
}

/** The active company's last account in this tab, or null. */
export function readLastAccount(): string | null {
  const company = activeIdentifier();
  if (company === null) return null;
  try {
    return parseLastAccounts(window.sessionStorage.getItem(LAST_ACCOUNT_STORAGE_KEY))[company] ?? null;
  } catch {
    return null;
  }
}
