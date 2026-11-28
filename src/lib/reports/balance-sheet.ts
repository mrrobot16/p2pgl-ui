import type { BalanceSheetFiguresFragment } from "@/graphql/generated/ledger";
import { addAmounts, type Amount } from "@/lib/money/amounts";
import { linesFromColumns, statementSection, type AccountFigures, type ReportSection } from "@/lib/reports/account-tree";

/**
 * gl-node closes the books into this equity row: every year's income less
 * expenses, as stored (negative for a profit). The screen shows it as the
 * *Net Income* row, not as an account (docs/parity/reports.md).
 */
export const NET_INCOME_ACCOUNT = "Equity:Net-Income";

export type BalanceSheetReport = {
  assets: ReportSection;
  liabilities: ReportSection;
  /** Equity's accounts, without the Net Income row. */
  equity: ReportSection;
  /** gl-node's `Equity:Net-Income` figures, per column; empty when the books have no income or expenses yet. */
  netIncome: Amount[][];
  /** Equity's accounts and Net Income, per column, in stored signs. */
  totalEquity: Amount[][];
  totalLiabilitiesAndEquity: Amount[][];
  /** Whether the screen may show totals it adds up itself; false when gl-node rounded a figure in any column. */
  showAddedTotals: boolean;
};

function withoutNetIncome(figures: readonly AccountFigures[]): AccountFigures[] {
  return figures.filter((entry) => entry.account !== NET_INCOME_ACCOUNT);
}

/**
 * gl-node's balance sheets, one per column (each as of its own date), as
 * the screen's sections. Every total in a column adds up rows of that
 * column's answer.
 */
export function balanceSheetReport(columns: readonly BalanceSheetFiguresFragment[]): BalanceSheetReport {
  const columnCount = columns.length;
  const section = (root: string, pick: (column: BalanceSheetFiguresFragment) => readonly AccountFigures[]) =>
    statementSection(root, linesFromColumns(columns.map(pick)), columnCount);
  const liabilities = section("Liabilities", (column) => column.liabilities);
  const equity = section("Equity", (column) => withoutNetIncome(column.equity));
  const netIncome = columns.map((column) => column.equity.filter((entry) => entry.account === NET_INCOME_ACCOUNT).flatMap((entry) => entry.balances));
  const totalEquity = netIncome.map((figures, index) => addAmounts(equity.total[index], figures));
  return {
    assets: section("Assets", (column) => column.assets),
    liabilities,
    equity,
    netIncome,
    totalEquity,
    totalLiabilitiesAndEquity: totalEquity.map((figures, index) => addAmounts(liabilities.total[index], figures)),
    showAddedTotals: columns.every((column) => column.exact)
  };
}
