import type { Amount, Amounts } from "@/lib/money/amounts";
import type { AccountTypes } from "@/lib/accounts/account-type-lookup";
import { linesFromColumns, statementSection, type AccountFigures, type ReportSection } from "@/lib/reports/account-tree";
import { PROFIT_AND_LOSS_SECTIONS, profitAndLossTotals, sectionOfAccount, type ProfitAndLossSectionKey, type ProfitAndLossSectionLayout } from "@/lib/reports/profit-and-loss-sections";
import type { AccountNames } from "@/lib/accounts/account-display";

/** A section of the statement: its place in the layout, its accounts and its total in stored signs. */
export type ProfitAndLossSection = ProfitAndLossSectionLayout & Pick<ReportSection, "nodes" | "total">;

export type ProfitAndLossReport = {
  /** The sections to show: *Income* and *Expenses*, and the others with a figure in some column. */
  sections: ReadonlyMap<ProfitAndLossSectionKey, ProfitAndLossSection>;
  /** Added up here, per column, a profit positive. */
  grossProfit: Amount[][];
  netOperatingIncome: Amount[][];
  /** Null with neither *Other Income* nor *Other Expenses*: *Net Operating Income* is then gl-node's `net` too. */
  netOtherIncome: Amount[][] | null;
  /** gl-node's `net` in each column: income less expenses, a profit positive. */
  net: Amount[][];
  /** Whether the screen may show totals it adds up itself; false when gl-node rounded a figure in any column. */
  showAddedTotals: boolean;
};

/** One column's income statement, as gl-node answers it: a period's, or one project's part of a period. */
export type IncomeStatementColumn = { income: readonly AccountFigures[]; expenses: readonly AccountFigures[]; net: Amounts; exact: boolean };

/**
 * gl-node's income statements, one per column, as QuickBooks' sections
 * (docs/parity/report-sections.md). Each column's totals add up rows of
 * that column's answer; Net Income is never added up here, it is each
 * answer's `net`.
 */
export function profitAndLossReport(columns: readonly IncomeStatementColumn[], types: AccountTypes, names: AccountNames): ProfitAndLossReport {
  const lines = { Income: linesFromColumns(columns.map((column) => column.income)), Expenses: linesFromColumns(columns.map((column) => column.expenses)) };
  const sections = new Map(
    PROFIT_AND_LOSS_SECTIONS.flatMap((layout) => {
      const sectionLines = lines[layout.root].filter((line) => sectionOfAccount(layout.root, line.account, types) === layout.key);
      const { nodes, total } = statementSection(layout.label, sectionLines, columns.length, names);
      return layout.always || nodes.length > 0 ? [[layout.key, { ...layout, nodes, total }] as const] : [];
    })
  );
  const totals = columns.map((column, index) => profitAndLossTotals((key) => sections.get(key)?.total[index] ?? []));
  return {
    sections,
    grossProfit: totals.map((column) => column.grossProfit),
    netOperatingIncome: totals.map((column) => column.netOperatingIncome),
    netOtherIncome: sections.has("other-income") || sections.has("other-expense") ? totals.map((column) => column.netOtherIncome) : null,
    net: columns.map((column) => column.net.map((amount) => ({ number: amount.number, currency: amount.currency }))),
    showAddedTotals: columns.every((column) => column.exact)
  };
}
