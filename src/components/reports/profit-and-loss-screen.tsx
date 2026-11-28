"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { ReportBody } from "@/components/reports/report-body";
import { ColumnsByFilter, PeriodFilters, replaceReportQuery } from "@/components/reports/report-filters";
import { ReportFrame } from "@/components/reports/report-frame";
import { ReportTable, blockKeys, type ReportBlock } from "@/components/reports/report-table";
import { IncomeStatementFiguresFragmentDoc, type IncomeStatementFiguresFragment } from "@/graphql/generated/ledger";
import { useCompanies } from "@/lib/companies/use-companies";
import { useLedgerQueries } from "@/lib/gl-node/use-ledger-query";
import { parentNames } from "@/lib/reports/account-tree";
import { columnFigures, columnRequests, type ColumnReport } from "@/lib/reports/column-requests";
import { formatDateRange } from "@/lib/reports/dates";
import { profitAndLossReport, type ProfitAndLossReport } from "@/lib/reports/profit-and-loss";
import { columnPeriods, columnsByQuery, joinQuery, readColumnsBy } from "@/lib/reports/report-columns";
import { EARLIEST_DATE, LATEST_DATE, periodQuery, readPeriodFilter } from "@/lib/reports/report-period";
import { useCollapsedNames } from "@/lib/reports/use-collapsed-names";

const PATH = "/reports/profit-loss";

const INCOME_STATEMENT: ColumnReport<IncomeStatementFiguresFragment> = {
  operationName: "ProfitAndLossColumns",
  field: "incomeStatement",
  fragment: IncomeStatementFiguresFragmentDoc,
  argumentNames: ["from", "to"]
};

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
  const parameters = new URLSearchParams(searchParameters.toString());
  const filter = readPeriodFilter(parameters);
  const columnsBy = readColumnsBy(parameters);
  const query = joinQuery(periodQuery(filter), columnsByQuery(columnsBy));

  // A column per period, then Total: gl-node's report for the whole range,
  // never the columns added up. An open end takes in everything in the
  // books on that side.
  const periods = columnPeriods(filter.range, columnsBy);
  const whole = { from: filter.range.from ?? EARLIEST_DATE, to: filter.range.to ?? LATEST_DATE };
  const columnLabels = [...periods.map((period) => period.label), "Total"];
  const answer = useLedgerQueries(columnRequests(INCOME_STATEMENT, [...periods.map(({ from, to }) => ({ from, to })), whole]));
  const report = answer.data ? profitAndLossReport(columnFigures<IncomeStatementFiguresFragment>(answer.data)) : null;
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
      filters={
        <>
          <PeriodFilters filter={filter} onChange={(next) => replaceReportQuery(PATH, joinQuery(periodQuery(next), columnsByQuery(columnsBy)))} />
          <ColumnsByFilter value={columnsBy} onChange={(next) => replaceReportQuery(PATH, joinQuery(periodQuery(filter), columnsByQuery(next)))} />
        </>
      }
    >
      <ReportBody
        columnCount={columnLabels.length}
        answer={answer}
        nodeUrl={active?.nodeUrl ?? ""}
        roundedNote={report !== null && !report.showAddedTotals ? "The node rounded some figures once, so the totals are left out: adding rounded figures up could be off. Net Income is the node's own." : null}
      >
        {report ? <ReportTable columnLabels={columnLabels} blocks={blocks} showTotals={report.showAddedTotals} collapsedNames={collapsed.names} onToggle={collapsed.toggle} /> : null}
      </ReportBody>
    </ReportFrame>
  );
}
