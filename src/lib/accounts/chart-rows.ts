import type { ChartOfAccountsQuery } from "@/graphql/generated/ledger/chart-of-accounts";
import { accountDetails } from "@/lib/accounts/account-details";
import type { AccountTypeKey } from "@/lib/accounts/account-types";
import { addAmounts, type Amounts } from "@/lib/money/amounts";

export type ChartAccount = ChartOfAccountsQuery["accounts"][number];

/** The roots whose accounts carry a balance on the chart, as QuickBooks shows it: the balance sheet's. */
const BALANCE_ROOTS: readonly string[] = ["Assets", "Liabilities", "Equity"];

/** The order of roots, as the reports; others follow by name. */
const ROOT_ORDER: readonly string[] = ["Assets", "Liabilities", "Equity", "Income", "Expenses"];

/**
 * A row of the chart: an account, or a part of account names that is no
 * account of its own (a root such as `Assets`, or `Expenses:Office` when
 * only its children are opened).
 */
export type ChartRow = {
  /** The full name so far (`Assets:Bank`). */
  name: string;
  /** The last part, what the row shows. */
  label: string;
  /** 0 for a root. */
  depth: number;
  /** The account, when the row is one. */
  account: ChartAccount | null;
  hasChildren: boolean;
  /**
   * The balance to show, in stored signs (Liabilities and Equity negative),
   * per currency: an account's own, or for a row with rows under it, its
   * own plus everything under it. Null when the chart shows none: income
   * and expense accounts (QuickBooks shows balances for balance sheet
   * accounts only), or a sum the screen may not add up (gl-node rounded a
   * figure).
   */
  balance: Amounts | null;
  /** The currency of a zero balance, when the row's accounts all take exactly one. */
  zeroCurrency: string | null;
};

type Node = { name: string; label: string; account: ChartAccount | null; children: Map<string, Node> };

function compareRoots(first: string, second: string): number {
  const firstIndex = ROOT_ORDER.indexOf(first);
  const secondIndex = ROOT_ORDER.indexOf(second);
  if (firstIndex !== -1 && secondIndex !== -1) return firstIndex - secondIndex;
  if (firstIndex !== -1) return -1;
  if (secondIndex !== -1) return 1;
  return first.localeCompare(second);
}

/** Each account's balances as of the day, from gl-node's balance sheet (its `Equity:Net-Income` is no account, so it matches none). */
export function balancesByAccount(balanceSheet: ChartOfAccountsQuery["balanceSheet"]): Map<string, Amounts> {
  return new Map([...balanceSheet.assets, ...balanceSheet.liabilities, ...balanceSheet.equity].map((entry) => [entry.account, entry.balances]));
}

/**
 * The chart's rows, in order: by root (Assets, Liabilities, Equity,
 * Income, Expenses), then by name, each row followed by the rows under
 * it. Closed accounts are left out, as the old app left out archived
 * ones; a row's sum covers the accounts the chart lists. `exact` is the
 * balance sheet's: when false, rows with rows under them show no sum.
 */
export function chartRows(accounts: readonly ChartAccount[], balances: ReadonlyMap<string, Amounts>, exact: boolean): ChartRow[] {
  const roots = new Map<string, Node>();
  for (const account of accounts) {
    if (account.closedOn !== null) continue;
    const parts = account.name.split(":");
    let level = roots;
    let node: Node | null = null;
    for (const [index, part] of parts.entries()) {
      const name = parts.slice(0, index + 1).join(":");
      const found: Node = level.get(part) ?? { name, label: part, account: null, children: new Map() };
      level.set(part, found);
      level = found.children;
      node = found;
    }
    if (node !== null) node.account = account;
  }

  const rows: ChartRow[] = [];
  // Adds the node's row and those under it; gives back what it covers: its balances and its accounts' currencies.
  function visit(node: Node, depth: number, root: string): { sum: Amounts; currencies: Set<string>; single: boolean } {
    const at = rows.length;
    rows.push({ name: node.name, label: node.label, depth, account: node.account, hasChildren: node.children.size > 0, balance: null, zeroCurrency: null });
    const own = node.account ? (balances.get(node.name) ?? []) : [];
    const currencies = new Set(node.account?.currencies ?? []);
    let single = node.account === null || node.account.currencies.length === 1;
    let sum: Amounts = own;
    for (const child of [...node.children.values()].sort((first, second) => first.label.localeCompare(second.label))) {
      const below = visit(child, depth + 1, root);
      sum = addAmounts(sum, below.sum);
      below.currencies.forEach((currency) => currencies.add(currency));
      single = single && below.single;
    }
    const row = rows[at];
    if (BALANCE_ROOTS.includes(root) && (!row.hasChildren || exact)) row.balance = row.hasChildren ? sum : own;
    row.zeroCurrency = single && currencies.size === 1 ? [...currencies][0] : null;
    return { sum, currencies, single };
  }

  for (const [root, node] of [...roots].sort(([first], [second]) => compareRoots(first, second))) visit(node, 0, root);
  return rows;
}

/** The rows a collapsed row hides are left out: those under it. */
export function visibleRows(rows: readonly ChartRow[], collapsedNames: ReadonlySet<string>): ChartRow[] {
  const shown: ChartRow[] = [];
  let hiddenBelow: number | null = null;
  for (const row of rows) {
    if (hiddenBelow !== null && row.depth > hiddenBelow) continue;
    hiddenBelow = row.hasChildren && collapsedNames.has(row.name) ? row.depth : null;
    shown.push(row);
  }
  return shown;
}

/**
 * The rows whose account name holds `text` (any case) and, when one is
 * chosen, whose account is of `type`, with the rows above them for where
 * they sit; every row for neither. Sums stay those of the whole chart.
 * An account without a type shows under no type, only under *All*.
 */
export function filterRows(rows: readonly ChartRow[], text: string, type: AccountTypeKey | null = null): ChartRow[] {
  const wanted = text.trim().toLowerCase();
  if (wanted === "" && type === null) return [...rows];
  const kept = new Set<string>();
  for (const row of rows) {
    if (row.account === null || !row.name.toLowerCase().includes(wanted)) continue;
    if (type !== null && accountDetails(row.account.metadata).type !== type) continue;
    const parts = row.name.split(":");
    parts.forEach((unused, index) => kept.add(parts.slice(0, index + 1).join(":")));
  }
  return rows.filter((row) => kept.has(row.name));
}
