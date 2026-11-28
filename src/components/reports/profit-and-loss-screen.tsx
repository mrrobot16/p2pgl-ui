"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { ReportBody } from "@/components/reports/report-body";
import { PeriodFilters, replaceReportQuery } from "@/components/reports/report-filters";
import { ReportFrame } from "@/components/reports/report-frame";
import { ReportTable, blockKeys, type ReportBlock } from "@/components/reports/report-table";
import { ProfitAndLossDocument } from "@/graphql/generated/ledger";
import { useCompanies } from "@/lib/companies/use-companies";
import { useLedgerQuery } from "@/lib/gl-node/use-ledger-query";
import { parentNames } from "@/lib/reports/account-tree";
import { formatDateRange } from "@/lib/reports/dates";
import { profitAndLossReport, type ProfitAndLossReport } from "@/lib/reports/profit-and-loss";
import { EARLIEST_DATE, LATEST_DATE, periodQuery, readPeriodFilter } from "@/lib/reports/report-period";
import { useCollapsedNames } from "@/lib/reports/use-collapsed-names";

const PATH = "/reports/profit-loss";
const COLUMN_LABELS = ["Total"] as const;

/**
 * The statement's layout, as the old app's and QuickBooks': Income, *Gross
 * Profit*, Expenses, *Net Operating Income*, *Net Income*. With no Cost of
 * Goods Sold or Other Income yet, Gross Profit is Total for Income (added
 * up here) and both net rows are gl-node's `net`. Income is stored
 * negative and shown positive.
 */
function profitAndLossBlocks(report: ProfitAndLossReport): ReportBlock[] {
  return [
    { kind: "section", key: "Income", label: "Income", nodes: report.income.nodes, total: report.income.total, sign: -1 },
    { kind: "line", key: "gross-profit", label: "Gross Profit", figures: report.income.total, sign: -1, fromNode: false },
    { kind: "section", key: "Expenses", label: "Expenses", nodes: report.expenses.nodes, total: report.expenses.total, sign: 1 },
    { kind: "line", key: "net-operating-income", label: "Net Operating Income", figures: report.net, sign: 1, fromNode: true },
    { kind: "line", key: "net-income", label: "Net Income", figures: report.net, sign: 1, fromNode: true }
  ];
}

export function ProfitAndLossScreen() {
  // useSearchParams needs a boundary in a static export.
  return (
    <Suspense fallback={null}>
      <ProfitAndLossContent />
    </Suspense>
  );
}

function ProfitAndLossContent() {
  const searchParameters = useSearchParams();
  const { active } = useCompanies();
  const filter = readPeriodFilter(new URLSearchParams(searchParameters.toString()));
  const query = periodQuery(filter);

  // An open end takes in everything in the books on that side.
  const answer = useLedgerQuery(ProfitAndLossDocument, { from: filter.range.from ?? EARLIEST_DATE, to: filter.range.to ?? LATEST_DATE });
  const report = answer.data ? profitAndLossReport(answer.data.incomeStatement) : null;
  const blocks = report ? profitAndLossBlocks(report) : [];
  const collapsed = useCollapsedNames();
  const accountParents = report ? [report.income, report.expenses].flatMap((section) => parentNames(section.nodes)) : [];

  return (
    <ReportFrame
      report="profit-and-loss"
      title="Profit and Loss"
      query={query}
      companyLabel={active?.label ?? ""}
      dateLine={formatDateRange(filter.range.from, filter.range.to)}
      receivedAt={answer.receivedAt}
      updating={answer.loading && report !== null}
      onExpandAll={collapsed.expandAll}
      onCollapseAll={() => collapsed.collapse([...blockKeys(blocks), ...accountParents])}
      filters={<PeriodFilters filter={filter} onChange={(next) => replaceReportQuery(PATH, periodQuery(next))} />}
    >
      <ReportBody
        columnCount={COLUMN_LABELS.length}
        answer={answer}
        nodeUrl={active?.nodeUrl ?? ""}
        roundedNote={report !== null && !report.showAddedTotals ? "The node rounded some figures once, so the totals are left out: adding rounded figures up could be off. Net Income is the node's own." : null}
      >
        {report ? <ReportTable columnLabels={COLUMN_LABELS} blocks={blocks} showTotals={report.showAddedTotals} collapsedNames={collapsed.names} onToggle={collapsed.toggle} /> : null}
      </ReportBody>
    </ReportFrame>
  );
}
