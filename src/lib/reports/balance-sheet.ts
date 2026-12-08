import type { BalanceSheetQuery } from "@/graphql/generated/ledger/balance-sheet";
import { addAmounts, type Amount } from "@/lib/money/amounts";
import { linesFromColumns, statementSection, type AccountFigures, type ReportSection } from "@/lib/reports/account-tree";

/**
 * gl-node closes the books into this equity row: every year's income less
 * expenses, as stored (negative for a profit). The screen shows it as the
 * *Net Income* row, not as an account (docs/parity/reports.md).
 */
export const NET_INCOME_ACCOUNT = "Equity:Net-Income";

/**
 * With a fiscal year start set, gl-node puts the years before the fiscal
 * year holding the date into this equity row, and only that year in
 * `Equity:Net-Income`. Shown as the *Retained Earnings* row, before Net
 * Income, as QuickBooks does.
 */
export const RETAINED_EARNINGS_ACCOUNT = "Equity:Retained-Earnings";

const COMPUTED_EQUITY: ReadonlySet<string> = new Set([NET_INCOME_ACCOUNT, RETAINED_EARNINGS_ACCOUNT]);

export type BalanceSheetReport = {
  assets: ReportSection;
  liabilities: ReportSection;
  /** Equity's accounts, without the Retained Earnings and Net Income rows. */
  equity: ReportSection;
  /** gl-node's `Equity:Retained-Earnings` figures, per column; empty without a fiscal year start or before a year closes. */
  retainedEarnings: Amount[][];
  /** gl-node's `Equity:Net-Income` figures, per column; empty when the books have no income or expenses yet. */
  netIncome: Amount[][];
  /** Equity's accounts, Retained Earnings and Net Income, per column, in stored signs. */
  totalEquity: Amount[][];
  totalLiabilitiesAndEquity: Amount[][];
  /** Whether the screen may show totals it adds up itself; false when gl-node rounded a figure in any column. */
  showAddedTotals: boolean;
};

function withoutComputedLines(figures: readonly AccountFigures[]): AccountFigures[] {
  return figures.filter((entry) => !COMPUTED_EQUITY.has(entry.account));
}

/**
 * gl-node's balance sheets, one per column (each as of its own date), as
 * the screen's sections. Every total in a column adds up rows of that
 * column's answer.
 */
export function balanceSheetReport(columns: BalanceSheetQuery["balanceSheets"]): BalanceSheetReport {
  const columnCount = columns.length;
  const section = (root: string, pick: (column: BalanceSheetQuery["balanceSheets"][number]) => readonly AccountFigures[]) =>
    statementSection(root, linesFromColumns(columns.map(pick)), columnCount);
  const liabilities = section("Liabilities", (column) => column.liabilities);
  const equity = section("Equity", (column) => withoutComputedLines(column.equity));
  const computedLine = (account: string) => columns.map((column) => column.equity.filter((entry) => entry.account === account).flatMap((entry) => entry.balances));
  const retainedEarnings = computedLine(RETAINED_EARNINGS_ACCOUNT);
  const netIncome = computedLine(NET_INCOME_ACCOUNT);
  const totalEquity = netIncome.map((figures, index) => addAmounts(equity.total[index], retainedEarnings[index], figures));
  return {
    assets: section("Assets", (column) => column.assets),
    liabilities,
    equity,
    retainedEarnings,
    netIncome,
    totalEquity,
    totalLiabilitiesAndEquity: totalEquity.map((figures, index) => addAmounts(liabilities.total[index], figures)),
    showAddedTotals: columns.every((column) => column.exact)
  };
}
