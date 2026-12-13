import type { ChartOfAccountsQuery } from "@/graphql/generated/ledger/chart-of-accounts";
import { accountNames, shownName, shownPath } from "@/lib/accounts/account-display";
import { accountDetails } from "@/lib/accounts/account-details";
import { mostUsedCurrency } from "@/lib/accounts/account-names";
import { BALANCE_SHEET_ROOTS, type AccountTypeKey } from "@/lib/accounts/account-type-keys";
import { compareChartRows, type ChartSort } from "@/lib/accounts/chart-sort";
import { balanceReadText, bankBalanceShown, bankName } from "@/lib/banking/bank-balance";
import { addAmounts, negateAmounts, type Amount, type Amounts } from "@/lib/money/amounts";
import { accountTypes, typeOfAccount } from "@/lib/accounts/account-type-lookup";

export type ChartAccount = ChartOfAccountsQuery["accounts"][number];

/**
 * The chart's order (docs/parity/chart-of-accounts.md, step 29): by type,
 * as QuickBooks lists them. `null` is where a root's accounts with no type
 * go: an asset or a liability after its root's types, income after Income
 * and expenses after Expenses.
 */
const CHART_ORDER: readonly { root: string; types: readonly (AccountTypeKey | null)[] }[] = [
  { root: "Assets", types: ["bank", "accounts-receivable", "other-current-asset", "fixed-asset", "other-asset", null] },
  { root: "Liabilities", types: ["accounts-payable", "credit-card", "other-current-liability", "long-term-liability", null] },
  { root: "Equity", types: ["equity", null] },
  { root: "Income", types: ["income", null] },
  { root: "Expenses", types: ["cost-of-goods-sold", "expenses", null] },
  { root: "Income", types: ["other-income"] },
  { root: "Expenses", types: ["other-expense"] }
];

const GROUP_ORDER: readonly string[] = CHART_ORDER.flatMap(({ root, types }) => types.map((type) => groupKey(root, type)));

/** Every type, in the chart's order. */
export const CHART_TYPES: readonly AccountTypeKey[] = CHART_ORDER.flatMap(({ types }) => types.filter((type) => type !== null));

// The types an account under each root may have.
const ROOT_TYPES = new Map<string, AccountTypeKey[]>();
for (const { root, types } of CHART_ORDER) ROOT_TYPES.set(root, [...(ROOT_TYPES.get(root) ?? []), ...types.filter((type) => type !== null)]);

// Liabilities and Equity are stored negative and shown positive, as on the reports.
const SHOWN_NEGATED_ROOTS: readonly string[] = ["Liabilities", "Equity"];

function groupKey(root: string, type: AccountTypeKey | null): string {
  return `${root}/${type ?? ""}`;
}

function rootOf(name: string): string {
  return name.split(":")[0];
}

/** Whether an account is on the balance sheet (the chart's *BAL*), not the Profit and Loss (*P&L*). */
export function onBalanceSheet(name: string): boolean {
  return BALANCE_SHEET_ROOTS.includes(rootOf(name));
}

/** The bank's own balance for an account it imports to; `readText` is its hover: *As of …*. */
export type ChartBankBalance = { accountId: string; amount: Amount; readText: string | null };

/**
 * A row of the chart: an account, or a part of account names listed as a
 * heading: one that is no account of its own (`Expenses:Office` when only
 * its children are opened), or a parent listed under another type.
 */
export type ChartRow = {
  /** The row's own key: a parent's name can be listed under two types. */
  key: string;
  /** The full name so far (`Assets:Bank`). */
  name: string;
  /** The name the row shows (docs/parity/chart-of-accounts.md, *Names shown*). */
  label: string;
  /** The whole path as it shows (`Assets › Main › Petty Cash`), which the filter also matches. */
  path: string;
  /** 0 for a row under no other. */
  depth: number;
  /** The type the row is listed under: the account's own, or its nearest parent's. */
  listedType: AccountTypeKey | null;
  /** The account, when the row is one. */
  account: ChartAccount | null;
  /** The account's own type; null for none, or one of another root. */
  ownType: AccountTypeKey | null;
  /** The account's own detail type. */
  detailType: string | null;
  /** The detail type it goes by: its own, or that of the parent whose type it goes by. */
  listedDetailType: string | null;
  hasChildren: boolean;
  /**
   * The balance as shown (Liabilities and Equity turned positive), per
   * currency: an account's own, or for a row with rows under it, its own
   * plus everything under it. Null when the chart shows none: income and
   * expense accounts (QuickBooks shows balances for balance sheet accounts
   * only), or a sum the screen may not add up (gl-node rounded a figure).
   */
  balance: Amounts | null;
  /** The currency of a zero balance, when the row's accounts all take exactly one. */
  zeroCurrency: string | null;
  /** One for each bank account that imports to it; they aren't added up. */
  bankBalances: readonly ChartBankBalance[];
};

type Node = { name: string; label: string; account: ChartAccount | null; children: Map<string, Node> };
type Branch = { row: ChartRow; branches: Branch[]; sum: Amounts; currencies: ReadonlySet<string>; single: boolean };

/** Each account's balances as of the day, from gl-node's balance sheet (its `Equity:Net-Income` is no account, so it matches none). */
export function balancesByAccount(balanceSheet: ChartOfAccountsQuery["balanceSheet"]): Map<string, Amounts> {
  return new Map([...balanceSheet.assets, ...balanceSheet.liabilities, ...balanceSheet.equity].map((entry) => [entry.account, entry.balances]));
}

/** The banks' own balances by the ledger account each imports to; none on a node without the company's banks. */
function bankBalancesByAccount(banks: ChartOfAccountsQuery["connectedBanks"]): Map<string, ChartBankBalance[]> {
  const balances = new Map<string, ChartBankBalance[]>();
  for (const bank of banks ?? []) {
    for (const { accountId, ledgerAccount, currentBalance, balanceReadAt } of bank.accounts) {
      const amount = ledgerAccount === null ? null : bankBalanceShown(currentBalance, ledgerAccount);
      if (ledgerAccount === null || amount === null) continue;
      balances.set(ledgerAccount, [...(balances.get(ledgerAccount) ?? []), { accountId, amount, readText: balanceReadText(balanceReadAt, bankName(bank)) }]);
    }
  }
  return balances;
}

function groupPlace(key: string): number {
  const index = GROUP_ORDER.indexOf(key);
  return index === -1 ? GROUP_ORDER.length : index;
}

/**
 * The chart's rows: by type in the chart's order, then by name, each row
 * followed by the rows under it; with a `sort`, the rows under no other by
 * it, whatever their type, and those under each row among themselves. An
 * account is listed under the type it goes by, so a subaccount of another
 * type than its parent's is apart from it, under its parent's name as a
 * heading. Closed accounts are left out, as the old app left out archived
 * ones; a row's sum covers the accounts listed under it. When the balance
 * sheet isn't `exact`, rows with rows under them show no sum.
 */
export function chartRows({ accounts, balanceSheet, connectedBanks }: ChartOfAccountsQuery, sort: ChartSort | null = null): ChartRow[] {
  const balances = balancesByAccount(balanceSheet);
  const bankBalances = bankBalancesByAccount(connectedBanks);
  const types = accountTypes(accounts);
  const names = accountNames(accounts);
  const detailTypes = new Map(accounts.map((account) => [account.name, accountDetails(account.metadata).detailType]));
  const fitting = (name: string) => ROOT_TYPES.get(rootOf(name)) ?? [];
  const ownType = (name: string) => fitting(name).find((type) => type === types.get(name)) ?? null;

  function listedDetailType(name: string): string | null {
    const own = detailTypes.get(name) ?? null;
    const parentEnd = name.lastIndexOf(":");
    if (own !== null || ownType(name) !== null || parentEnd === -1) return own;
    return listedDetailType(name.slice(0, parentEnd));
  }

  const groups = new Map<string, { type: AccountTypeKey | null; top: Map<string, Node> }>();
  for (const account of accounts) {
    if (account.closedOn !== null) continue;
    const parts = account.name.split(":");
    const type = typeOfAccount(account.name, types, fitting(account.name));
    const key = groupKey(parts[0], type);
    const group = groups.get(key) ?? { type, top: new Map<string, Node>() };
    groups.set(key, group);
    let level = group.top;
    let node: Node | null = null;
    // The root has no row of its own.
    for (let index = 1; index < parts.length; index += 1) {
      const found: Node = level.get(parts[index]) ?? { name: parts.slice(0, index + 1).join(":"), label: shownName(names, parts.slice(0, index + 1).join(":")), account: null, children: new Map() };
      level.set(parts[index], found);
      level = found.children;
      node = found;
    }
    if (node !== null) node.account = account;
  }

  const mainCurrency = mostUsedCurrency(accounts);
  function ordered(branches: Branch[]): Branch[] {
    return sort === null ? branches : branches.sort((first, second) => compareChartRows(first.row, second.row, sort, mainCurrency));
  }

  // The nodes of one level by name, with what each covers: its balances and its accounts' currencies.
  function branchesOf(level: ReadonlyMap<string, Node>, depth: number, group: string, type: AccountTypeKey | null): Branch[] {
    return [...level.values()]
      .sort((first, second) => first.label.localeCompare(second.label))
      .map((node) => {
        const branches = ordered(branchesOf(node.children, depth + 1, group, type));
        const own = node.account ? (balances.get(node.name) ?? []) : [];
        const sum = branches.length === 0 ? own : addAmounts(own, ...branches.map((branch) => branch.sum));
        const currencies = new Set([...(node.account?.currencies ?? []), ...branches.flatMap((branch) => [...branch.currencies])]);
        const single = (node.account === null || node.account.currencies.length === 1) && branches.every((branch) => branch.single);
        const showsBalance = onBalanceSheet(node.name) && (branches.length === 0 || balanceSheet.exact);
        const row: ChartRow = {
          key: `${group}/${node.name}`,
          name: node.name,
          label: node.label,
          path: shownPath(names, node.name),
          depth,
          listedType: type,
          account: node.account,
          ownType: node.account ? ownType(node.name) : null,
          detailType: node.account ? (detailTypes.get(node.name) ?? null) : null,
          listedDetailType: node.account ? listedDetailType(node.name) : null,
          hasChildren: branches.length > 0,
          balance: !showsBalance ? null : SHOWN_NEGATED_ROOTS.includes(rootOf(node.name)) ? negateAmounts(sum) : sum,
          zeroCurrency: single && currencies.size === 1 ? [...currencies][0] : null,
          bankBalances: node.account ? (bankBalances.get(node.name) ?? []) : []
        };
        return { row, branches, sum, currencies, single };
      });
  }

  const flat = (branches: readonly Branch[]): ChartRow[] => branches.flatMap((branch) => [branch.row, ...flat(branch.branches)]);
  const inTypeOrder = [...groups].sort(([first], [second]) => groupPlace(first) - groupPlace(second) || first.localeCompare(second));
  return flat(ordered(inTypeOrder.flatMap(([key, group]) => branchesOf(group.top, 0, key, group.type))));
}

/** The rows a collapsed row hides are left out: those under it. `collapsed` holds row keys. */
export function visibleRows(rows: readonly ChartRow[], collapsed: ReadonlySet<string>): ChartRow[] {
  const shown: ChartRow[] = [];
  let hiddenBelow: number | null = null;
  for (const row of rows) {
    if (hiddenBelow !== null && row.depth > hiddenBelow) continue;
    hiddenBelow = row.hasChildren && collapsed.has(row.key) ? row.depth : null;
    shown.push(row);
  }
  return shown;
}
