import type { ProfitAndLossQuery } from "@/graphql/generated/ledger";
import type { Amount } from "@/lib/money/amounts";
import { statementSection, type ReportLine, type ReportSection } from "@/lib/reports/account-tree";

/** One column (Total) until *Display columns by* is built. */
const COLUMN_COUNT = 1;

export type ProfitAndLossReport = {
  from: string;
  to: string;
  income: ReportSection;
  expenses: ReportSection;
  /**
   * gl-node's `net`, per column: income less expenses, a profit positive.
   * The screen shows it as both *Net Operating Income* and *Net Income*
   * until accounts have categories (no Other Income or Expenses yet).
   */
  net: Amount[][];
  /** Whether the screen may show totals it adds up itself; false when gl-node rounded a figure. */
  showAddedTotals: boolean;
};

type AccountBalances = ProfitAndLossQuery["incomeStatement"]["income"];

function linesOf(balances: AccountBalances): ReportLine[] {
  return balances.map((balance) => ({ account: balance.account, columns: [balance.balances] }));
}

/**
 * gl-node's income statement as the screen's sections. Totals for Income
 * and Expenses add up rows of this one answer; Net Income is never added
 * up here, it is gl-node's `net`.
 */
export function profitAndLossReport(answer: ProfitAndLossQuery["incomeStatement"]): ProfitAndLossReport {
  return {
    from: answer.from,
    to: answer.to,
    income: statementSection("Income", linesOf(answer.income), COLUMN_COUNT),
    expenses: statementSection("Expenses", linesOf(answer.expenses), COLUMN_COUNT),
    net: [answer.net.map((amount) => ({ number: amount.number, currency: amount.currency }))],
    showAddedTotals: answer.exact
  };
}
