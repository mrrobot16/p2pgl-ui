import type { PlDetailStatementFragment } from "@/graphql/generated/ledger/pl-detail";
import { addAmounts, amountsAreZero, negateAmounts, type Amount, type Amounts } from "@/lib/money/amounts";
import { DETAIL_ROOTS, type DetailLine, type DetailLines, type DetailRoot } from "@/lib/reports/pl-detail-lines";
import { accountTitle } from "@/lib/transactions/transaction-rows";

/** How a root's figures are shown: Income with its sign flipped (shown positive), Expenses as stored. */
type DisplaySign = 1 | -1;

const SIGNS: Record<DetailRoot, DisplaySign> = { Income: -1, Expenses: 1 };

/**
 * An account of the report, nested by its `:` parts as on the Profit and
 * Loss, with its lines. `own` is gl-node's figure for it in the period
 * (`incomeStatement`), `[]` for an account whose lines come to nothing, and
 * null for a heading that is no account of the statement (a path part with
 * no lines). `total` is `own` and every account under it added up.
 * Figures in stored signs.
 */
export type DetailAccount = {
  name: string;
  label: string;
  depth: number;
  own: Amount[] | null;
  lines: DetailLine[];
  children: DetailAccount[];
  total: Amount[];
};

export type DetailSection = { root: DetailRoot; accounts: DetailAccount[]; total: Amount[]; sign: DisplaySign };

export type PlDetailReport = {
  sections: DetailSection[];
  /** gl-node's net income for the period: income less expenses, a profit positive. */
  net: Amount[];
  /** Whether the totals the screen adds up are shown: false when gl-node rounded a figure. */
  exact: boolean;
};

type MutableAccount = { name: string; label: string; depth: number; own: Amount[] | null; lines: DetailLine[]; children: Map<string, MutableAccount> };

function finish(account: MutableAccount): DetailAccount {
  const children = [...account.children.values()].sort((first, second) => first.label.localeCompare(second.label)).map(finish);
  const total = addAmounts(account.own ?? [], ...children.map((child) => child.total));
  return { name: account.name, label: account.label, depth: account.depth, own: account.own, lines: account.lines, children, total };
}

/** The account named `name` under the root's accounts, made along with the headings over it. */
function place(level: Map<string, MutableAccount>, root: DetailRoot, name: string): MutableAccount {
  const [first, ...rest] = name.split(":");
  // An account named after its root itself (`Income`) sits at the top.
  const parts = first === root && rest.length > 0 ? rest : [name];
  let path = parts === rest ? root : "";
  let current = level;
  let account: MutableAccount | null = null;
  for (const [depth, part] of parts.entries()) {
    path = path === "" ? part : `${path}:${part}`;
    account = current.get(part) ?? { name: path, label: part, depth, own: null, lines: [], children: new Map() };
    current.set(part, account);
    current = account.children;
  }
  if (account === null) throw new Error("An account name has a part.");
  return account;
}

function detailSection(root: DetailRoot, figures: PlDetailStatementFragment["income"], lines: readonly DetailLine[]): DetailSection {
  const top = new Map<string, MutableAccount>();
  for (const figure of figures) {
    if (amountsAreZero(figure.balances)) continue;
    place(top, root, figure.account).own = figure.balances.map((amount) => ({ number: amount.number, currency: amount.currency }));
  }
  for (const line of lines) {
    const account = place(top, root, line.account);
    // An account whose lines come to nothing over the period isn't in the statement: its total is zero.
    account.own ??= [];
    account.lines.push(line);
  }
  const accounts = [...top.values()].sort((first, second) => first.label.localeCompare(second.label)).map(finish);
  return { root, accounts, total: addAmounts(...accounts.map((account) => account.total)), sign: SIGNS[root] };
}

/**
 * The report from one income statement and the lines of the same period:
 * Income, then Expenses, each account with its lines in gl-node's order
 * (oldest first). An account with lines but no figure (they come to
 * nothing) is kept; one with neither is left out, as on the Profit and Loss.
 */
export function plDetailReport(statement: PlDetailStatementFragment, lines: DetailLines): PlDetailReport {
  return {
    sections: [detailSection("Income", statement.income, lines.Income), detailSection("Expenses", statement.expenses, lines.Expenses)],
    net: statement.net.map((amount) => ({ number: amount.number, currency: amount.currency })),
    exact: statement.exact
  };
}

/** Joins the first request's lines and the rest, each root's in order. */
export function joinLines(first: DetailLines, more: DetailLines | null): DetailLines {
  return { Income: [...first.Income, ...(more?.Income ?? [])], Expenses: [...first.Expenses, ...(more?.Expenses ?? [])] };
}

function walk(accounts: readonly DetailAccount[]): DetailAccount[] {
  return accounts.flatMap((account) => [account, ...walk(account.children)]);
}

/** The *Account* filter's choices: every income and expense account the report shows, in its order. */
export function accountChoices(report: PlDetailReport): { value: string; label: string }[] {
  return report.sections.flatMap((section) => walk(section.accounts)).map((account) => ({ value: account.name, label: accountTitle(account.name) }));
}

/** The account the filter names, with its section; null when the report doesn't show it. */
export function findAccount(report: PlDetailReport, name: string): { section: DetailSection; account: DetailAccount } | null {
  for (const section of report.sections) {
    const account = walk(section.accounts).find((each) => each.name === name);
    if (account) return { section, account };
  }
  return null;
}

/** How many lines the accounts hold, those under them too. */
export function lineCount(accounts: readonly DetailAccount[]): number {
  return walk(accounts).reduce((count, account) => count + account.lines.length, 0);
}

/** The key a section is collapsed under, apart from account names. */
export function sectionKey(root: DetailRoot): string {
  return `section:${root}`;
}

/**
 * A row of the report's one table, top to bottom:
 * - `section`: *Income* or *Expenses*; collapsed, its total;
 * - `account`: an account's heading; collapsed, its total;
 * - `line`: one of its lines;
 * - `total`: *Total for <account>* or *Total for <section>*;
 * - `net`: *Net Operating Income* and *Net Income*.
 * `figures` are shown as they are (signs already turned for display); null
 * for a figure left out (an added total when gl-node rounded one).
 */
export type DetailRow =
  | { kind: "section"; key: string; label: string; collapsed: boolean; figures: Amount[] | null }
  | { kind: "account"; key: string; label: string; name: string; depth: number; collapsed: boolean; figures: Amount[] | null }
  | { kind: "line"; key: string; line: DetailLine; amount: Amount; balance: Amount | null }
  | { kind: "total"; key: string; label: string; depth: number; figures: Amount[] | null; strong: boolean }
  | { kind: "net"; key: string; label: string; figures: Amount[] };

function shown(amounts: Amounts, sign: DisplaySign): Amount[] {
  return sign === -1 ? negateAmounts(amounts) : [...amounts];
}

/**
 * The line's running total in its own currency from the period's start
 * (`periodBalance`): matched by currency, since a currency with no line
 * since the period began isn't listed.
 */
export function lineBalance(line: DetailLine): Amount | null {
  const balance = line.periodBalance.find((amount) => amount.currency === line.amount.currency);
  return balance ? { number: balance.number, currency: balance.currency } : null;
}

/**
 * An account's total: gl-node's own figure for an account with none under
 * it; for a parent, its figures added up (as the Profit and Loss does),
 * left out when gl-node rounded one.
 */
function accountTotal(account: DetailAccount, exact: boolean): Amount[] | null {
  if (account.children.length === 0) return account.own ?? [];
  return exact ? account.total : null;
}

function accountRows(accounts: readonly DetailAccount[], sign: DisplaySign, depthFrom: number, exact: boolean, collapsed: ReadonlySet<string>): DetailRow[] {
  return accounts.flatMap((account): DetailRow[] => {
    const depth = account.depth - depthFrom;
    const total = accountTotal(account, exact);
    const figures = total === null ? null : shown(total, sign);
    const closed = collapsed.has(account.name);
    const heading: DetailRow = { kind: "account", key: account.name, label: account.label, name: account.name, depth, collapsed: closed, figures };
    if (closed) return [heading];
    const lines = account.lines.map((line): DetailRow => {
      const balance = lineBalance(line);
      return { kind: "line", key: line.id, line, amount: shown([line.amount], sign)[0], balance: balance ? shown([balance], sign)[0] : null };
    });
    const rows: DetailRow[] = [heading, ...lines, ...accountRows(account.children, sign, depthFrom, exact, collapsed)];
    if (figures !== null) rows.push({ kind: "total", key: `${account.name} total`, label: `Total for ${account.label}`, depth, figures, strong: false });
    return rows;
  });
}

/**
 * The rows to draw. With an account chosen, its accounts and their totals
 * only, from the top (no sections, no Net Income, as the old app); without,
 * both sections with their totals, then *Net Operating Income* and *Net
 * Income*, gl-node's net (no Other Income or Expenses yet).
 */
export function detailRows(report: PlDetailReport, chosen: string | null, collapsed: ReadonlySet<string>): DetailRow[] {
  const found = chosen === null ? null : findAccount(report, chosen);
  if (found) return accountRows([found.account], found.section.sign, found.account.depth, report.exact, collapsed);

  const rows = DETAIL_ROOTS.flatMap((root): DetailRow[] => {
    const section = report.sections.find((each) => each.root === root);
    if (!section) return [];
    const key = sectionKey(root);
    const figures = report.exact ? shown(section.total, section.sign) : null;
    const closed = collapsed.has(key);
    const heading: DetailRow = { kind: "section", key, label: root, collapsed: closed, figures };
    if (closed) return [heading];
    const total: DetailRow[] = figures === null ? [] : [{ kind: "total", key: `${key} total`, label: `Total for ${root}`, depth: -1, figures, strong: true }];
    return [heading, ...accountRows(section.accounts, section.sign, 0, report.exact, collapsed), ...total];
  });
  return [
    ...rows,
    { kind: "net", key: "net-operating-income", label: "Net Operating Income", figures: report.net },
    { kind: "net", key: "net-income", label: "Net Income", figures: report.net }
  ];
}

/** Every section and account, for *Collapse all*. */
export function collapsibleKeys(report: PlDetailReport): string[] {
  return report.sections.flatMap((section) => [sectionKey(section.root), ...walk(section.accounts).map((account) => account.name)]);
}
