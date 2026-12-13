import type { TrialBalanceQuery } from "@/graphql/generated/ledger/trial-balance";
import type { Amount } from "@/lib/money/amounts";
import { buildReportSections, type ReportLine, type ReportSection } from "@/lib/reports/account-tree";
import type { AccountNames } from "@/lib/accounts/account-display";

/** The Debit and Credit columns. */
export const TRIAL_BALANCE_COLUMN_COUNT = 2;

export type TrialBalanceReport = {
  at: string;
  sections: ReportSection[];
  /** gl-node's own totals, per currency, always shown. */
  totalDebits: Amount[];
  totalCredits: Amount[];
  /**
   * Whether the screen may show totals it adds up itself (sections and
   * parents). A report gl-node marks inexact shows its rows and its own
   * totals only.
   */
  showAddedTotals: boolean;
};

/**
 * gl-node's trial balance as the screen's sections: each account's
 * debits and credits per currency (a currency in only one of them, the
 * side its balance is on), and gl-node's totals per currency.
 */
export function trialBalanceReport(answer: TrialBalanceQuery["trialBalance"], names: AccountNames): TrialBalanceReport {
  const lines: ReportLine[] = answer.rows.map((row) => ({
    account: row.account,
    columns: [[...row.debits], [...row.credits]]
  }));
  return {
    at: answer.at,
    sections: buildReportSections(lines, TRIAL_BALANCE_COLUMN_COUNT, names),
    totalDebits: [...answer.totalDebits],
    totalCredits: [...answer.totalCredits],
    showAddedTotals: answer.exact
  };
}
