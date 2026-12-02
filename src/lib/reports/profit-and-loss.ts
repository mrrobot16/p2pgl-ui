import type { IncomeStatementFiguresFragment } from "@/graphql/generated/ledger/profit-and-loss";
import type { Amount } from "@/lib/money/amounts";
import { linesFromColumns, statementSection, type ReportSection } from "@/lib/reports/account-tree";

export type ProfitAndLossReport = {
  income: ReportSection;
  expenses: ReportSection;
  /**
   * gl-node's `net` in each column: income less expenses, a profit
   * positive. The screen shows it as both *Net Operating Income* and *Net
   * Income* until accounts have categories (no Other Income or Expenses yet).
   */
  net: Amount[][];
  /** Whether the screen may show totals it adds up itself; false when gl-node rounded a figure in any column. */
  showAddedTotals: boolean;
};

/**
 * gl-node's income statements, one per column, as the screen's sections.
 * Each column's totals for Income and Expenses add up rows of that
 * column's answer; Net Income is never added up here, it is each answer's
 * `net`.
 */
export function profitAndLossReport(columns: readonly IncomeStatementFiguresFragment[]): ProfitAndLossReport {
  const columnCount = columns.length;
  return {
    income: statementSection("Income", linesFromColumns(columns.map((column) => column.income)), columnCount),
    expenses: statementSection("Expenses", linesFromColumns(columns.map((column) => column.expenses)), columnCount),
    net: columns.map((column) => column.net.map((amount) => ({ number: amount.number, currency: amount.currency }))),
    showAddedTotals: columns.every((column) => column.exact)
  };
}
