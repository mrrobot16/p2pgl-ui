import type { ReportBlock } from "@/components/reports/report-table";
import type { Amounts } from "@/lib/money/amounts";
import type { ProfitAndLossSectionKey } from "@/lib/reports/profit-and-loss-sections";
import type { ProfitAndLossReport } from "@/lib/reports/profit-and-loss";

/**
 * QuickBooks' layout (docs/parity/report-sections.md): Income, Cost of
 * Goods Sold, *Gross Profit*, Expenses, *Net Operating Income*, Other
 * Income, Other Expenses, *Net Other Income*, *Net Income*. Net Income is
 * gl-node's `net`, and so is Net Operating Income with no other income or
 * expenses; the other rows are added up here.
 */
export function profitAndLossBlocks(report: ProfitAndLossReport): ReportBlock[] {
  const section = (key: ProfitAndLossSectionKey): ReportBlock[] => {
    const found = report.sections.get(key);
    return found ? [{ kind: "section", key, label: found.label, nodes: found.nodes, total: found.total, sign: found.sign }] : [];
  };
  const line = (key: string, label: string, figures: readonly Amounts[], fromNode: boolean): ReportBlock => ({ kind: "line", key, label, figures, sign: 1, fromNode });
  const { netOtherIncome } = report;
  return [
    ...section("income"),
    ...section("cost-of-goods-sold"),
    line("gross-profit", "Gross Profit", report.grossProfit, false),
    ...section("expenses"),
    netOtherIncome ? line("net-operating-income", "Net Operating Income", report.netOperatingIncome, false) : line("net-operating-income", "Net Operating Income", report.net, true),
    ...section("other-income"),
    ...section("other-expense"),
    ...(netOtherIncome ? [line("net-other-income", "Net Other Income", netOtherIncome, false)] : []),
    line("net-income", "Net Income", report.net, true)
  ];
}
