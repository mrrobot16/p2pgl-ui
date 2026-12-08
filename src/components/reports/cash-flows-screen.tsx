"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { ReportBody } from "@/components/reports/report-body";
import { replaceReportQuery } from "@/components/reports/report-filters";
import { ReportFrame } from "@/components/reports/report-frame";
import { ReportTable, blockKeys, blocksWithChange, findSectionBlock, type ReportBlock, type SectionBlock } from "@/components/reports/report-table";
import { StatementFilterFields } from "@/components/reports/statement-filter-fields";
import { CashFlowsDocument, type CashFlowsQuery } from "@/graphql/generated/ledger/cash-flows";
import { useCompanies } from "@/lib/companies/use-companies";
import { useLedgerQueries } from "@/lib/gl-node/use-ledger-query";
import type { Amounts } from "@/lib/money/amounts";
import { parentNames, type ReportSection } from "@/lib/reports/account-tree";
import { cashFlowReport, endsBeforeItStarts, netIncomeAddress, type CashFlowReport } from "@/lib/reports/cash-flows";
import { CHANGE_COLUMN_LABELS } from "@/lib/reports/change-columns";
import { profitAndLossColumns, readStatementFilters, statementQuery } from "@/lib/reports/statement-columns";
import { useCollapsedNames } from "@/lib/reports/use-collapsed-names";

// Loaded when a figure is clicked: the report stays within its first-load budget.
const ReportDrillDown = dynamic(() => import("@/components/reports/report-drill-down").then((loaded) => loaded.ReportDrillDown), { ssr: false });

const PATH = "/app/reports/cash-flows";

/** A section of accounts. Its figures are cash brought in, minus the accounts' changes, so the entries behind them are flipped. */
function accountsBlock(section: ReportSection, label: string): SectionBlock {
  return { kind: "section", key: section.root, label, nodes: section.nodes, total: section.total, sign: 1, entrySign: -1 };
}

function lineBlock(key: string, label: string, figures: readonly Amounts[]): ReportBlock {
  return { kind: "line", key, label, figures, sign: 1, fromNode: true };
}

/**
 * QuickBooks' layout (docs/parity/cash-flows.md). Every total is gl-node's
 * own, but the adjustments', which is added up here. `addresses`: the
 * Profit and Loss behind each column's Net Income.
 */
function cashFlowBlocks(report: CashFlowReport, addresses: readonly string[]): ReportBlock[] {
  return [
    {
      kind: "group",
      key: "operating",
      label: "Operating Activities",
      leadingRows: [{ key: "net-income", label: "Net Income", figures: report.netIncome, links: { name: "Profit and Loss", addresses } }],
      sections: [accountsBlock(report.adjustments, "Adjustments to reconcile Net Income to net cash provided by operations")],
      total: report.operatingTotal,
      totalLabel: "Net cash provided by operating activities",
      totalFromNode: true,
      sign: 1
    },
    { ...accountsBlock(report.investing, "Investing Activities"), total: report.investingTotal, totalLabel: "Net cash provided by investing activities", totalFromNode: true },
    { ...accountsBlock(report.financing, "Financing Activities"), total: report.financingTotal, totalLabel: "Net cash provided by financing activities", totalFromNode: true },
    lineBlock("net-change", "Net cash increase for period", report.netChange),
    lineBlock("cash-at-start", "Cash at beginning of period", report.cashAtStart),
    lineBlock("cash-at-end", "Cash at end of period", report.cashAtEnd)
  ];
}

export function CashFlowsScreen() {
  // useSearchParams needs a boundary in a static export.
  return (
    <Suspense fallback={null}>
      <CashFlowsContent />
    </Suspense>
  );
}

function CashFlowsContent() {
  const searchParameters = useSearchParams();
  const { active } = useCompanies();
  const filters = readStatementFilters(new URLSearchParams(searchParameters.toString()));
  const query = statementQuery(filters);
  // gl-node refuses such a range: nothing is asked, and the card says why.
  const inverted = endsBeforeItStarts(filters.period.range);
  const statementColumns = profitAndLossColumns(filters);
  const asked = { query, ...statementColumns, netIncomeAddresses: statementColumns.columns.map((column) => netIncomeAddress(column, filters)) };
  // Every column in one question, so all of them come from one state of the books.
  const sent = useLedgerQueries(inverted ? [] : [{ operation: CashFlowsDocument.toString(), variables: { periods: asked.columns } }], asked);
  // Nothing was asked for an inverted range, so its answer holds nothing to show.
  const data = inverted ? null : ((sent.data?.[0] as CashFlowsQuery | undefined) ?? null);
  const answer = { ...sent, data };
  // The columns of the answer shown: while new ones load, the last answer stays under its own headings.
  const shown = data === null ? asked : (answer.askedWith ?? asked);
  const { columns, labels: answerLabels, dateLine, compared, limitNote } = shown;
  // A comparison is followed by its change columns, from the two answers of one response.
  const columnLabels = compared ? [...answerLabels, ...CHANGE_COLUMN_LABELS] : answerLabels;
  const report = data ? cashFlowReport(data.cashFlowStatements) : null;
  const statementBlocks = report ? cashFlowBlocks(report, shown.netIncomeAddresses) : [];
  const blocks = report && compared ? blocksWithChange(statementBlocks, report.showAddedTotals) : statementBlocks;
  const collapsed = useCollapsedNames();
  // The section drilled into, and the filters it was opened under: a new filter shows the summary again.
  const [drill, setDrill] = useState<{ query: string; sectionKey: string; columnIndex: number } | null>(null);
  const drilled = drill !== null && drill.query === query && shown.query === query && report !== null ? findSectionBlock(blocks, drill.sectionKey) : null;
  const accountParents = report ? [report.adjustments, report.investing, report.financing].flatMap((section) => parentNames(section.nodes)) : [];

  return (
    <ReportFrame
      report="cash-flows"
      title="Statement of Cash Flows"
      query={query}
      companyLabel={active?.label ?? ""}
      dateLine={dateLine}
      receivedAt={data === null ? null : answer.receivedAt}
      updating={answer.loading && report !== null}
      columnCount={drilled !== null || inverted ? 1 : columnLabels.length}
      treeControls={drilled !== null || inverted ? null : { onExpandAll: collapsed.expandAll, onCollapseAll: () => collapsed.collapse([...blockKeys(blocks), ...accountParents]) }}
      filters={<StatementFilterFields filters={filters} onChange={(next) => replaceReportQuery(PATH, statementQuery(next))} />}
    >
      {inverted ? (
        <p role="alert" className="py-8 text-center text-sm text-[var(--color-text-primary)]">
          From is after To. Choose an earlier From date.
        </p>
      ) : (
        <ReportBody
          columnCount={columnLabels.length}
          answer={answer}
          nodeUrl={active?.nodeUrl ?? ""}
          limitNote={drilled === null ? limitNote : null}
          roundedNote={
            report !== null && !report.showAddedTotals
              ? "The node rounded some figures once, so the totals for adjustments and parent accounts are left out: adding rounded figures up could be off. The other totals are the node's own."
              : null
          }
          differenceNote={
            report !== null && drilled === null && !report.addsUp
              ? "The three sections don't add up to the change in cash. This happens with currency conversions, or with holdings booked at a cost or price."
              : null
          }
        >
          {report === null ? null : drill !== null && drilled !== null ? (
            <ReportDrillDown
              reportTitle="Statement of Cash Flows"
              section={drilled}
              columnIndex={drill.columnIndex}
              columnLabel={columnLabels.length > 1 ? columnLabels[drill.columnIndex] : null}
              range={columns[drill.columnIndex]}
              showTotals={report.showAddedTotals}
              nodeUrl={active?.nodeUrl ?? ""}
              onBack={() => setDrill(null)}
            />
          ) : (
            <ReportTable
              columnLabels={columnLabels}
              blocks={blocks}
              showTotals={report.showAddedTotals}
              collapsedNames={collapsed.names}
              onToggle={collapsed.toggle}
              onDrill={(sectionKey, columnIndex) => setDrill({ query: shown.query, sectionKey, columnIndex })}
              drillableColumns={columns.length}
              wide={columnLabels.length > 1 ? { totalLast: !compared } : null}
            />
          )}
        </ReportBody>
      )}
    </ReportFrame>
  );
}
