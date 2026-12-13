"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { ReportBody } from "@/components/reports/report-body";
import { replaceReportQuery } from "@/components/reports/report-filters";
import { StatementFilterFields } from "@/components/reports/statement-filter-fields";
import { ReportFrame } from "@/components/reports/report-frame";
import { ReportTable, blocksWithChange, blockKeys, findSectionBlock, type ReportBlock } from "@/components/reports/report-table";
import { ProfitAndLossDocument } from "@/graphql/generated/ledger/profit-and-loss";
import { useCompanies } from "@/lib/companies/use-companies";
import { useLedgerQuery } from "@/lib/gl-node/use-ledger-query";
import { accountTypes } from "@/lib/accounts/account-type-lookup";
import type { Amounts } from "@/lib/money/amounts";
import type { ProfitAndLossSectionKey } from "@/lib/reports/profit-and-loss-sections";
import { profitAndLossReport, type ProfitAndLossReport } from "@/lib/reports/profit-and-loss";
import { profitAndLossColumns, readStatementFilters, statementQuery } from "@/lib/reports/statement-columns";
import { CHANGE_COLUMN_LABELS } from "@/lib/reports/change-columns";
import { useCollapsedNames } from "@/lib/reports/use-collapsed-names";
import { accountNames } from "@/lib/accounts/account-display";

// Loaded when a figure is clicked: the report stays within its first-load budget.
const ReportDrillDown = dynamic(() => import("@/components/reports/report-drill-down").then((loaded) => loaded.ReportDrillDown), { ssr: false });

const PATH = "/app/reports/profit-loss";

/**
 * QuickBooks' layout (docs/parity/report-sections.md): Income, Cost of
 * Goods Sold, *Gross Profit*, Expenses, *Net Operating Income*, Other
 * Income, Other Expenses, *Net Other Income*, *Net Income*. Net Income is
 * gl-node's `net`, and so is Net Operating Income with no other income or
 * expenses; the other rows are added up here.
 */
function profitAndLossBlocks(report: ProfitAndLossReport): ReportBlock[] {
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
  const filters = readStatementFilters(new URLSearchParams(searchParameters.toString()));
  const query = statementQuery(filters);
  const asked = { query, ...profitAndLossColumns(filters) };
  // Every column in one question, so all of them come from one state of the books.
  const answer = useLedgerQuery(ProfitAndLossDocument, { periods: asked.columns }, asked);
  // The columns of the answer shown: while new ones load, the last answer stays under its own headings.
  const shown = answer.askedWith ?? asked;
  const { columns, labels: answerLabels, dateLine, compared, limitNote } = shown;
  // A comparison is followed by its change columns, from the two answers of one response.
  const columnLabels = compared ? [...answerLabels, ...CHANGE_COLUMN_LABELS] : answerLabels;
  const report = answer.data ? profitAndLossReport(answer.data.incomeStatements, accountTypes(answer.data.accounts), accountNames(answer.data.accounts)) : null;
  const statementBlocks = report ? profitAndLossBlocks(report) : [];
  const blocks = report && compared ? blocksWithChange(statementBlocks, report.showAddedTotals) : statementBlocks;
  const collapsed = useCollapsedNames();
  // The section drilled into, and the filters it was opened under: a new filter shows the summary again.
  const [drill, setDrill] = useState<{ query: string; sectionKey: string; columnIndex: number } | null>(null);
  const drilled = drill !== null && drill.query === query && shown.query === query && report !== null ? findSectionBlock(blocks, drill.sectionKey) : null;

  return (
    <ReportFrame
      report="profit-and-loss"
      title="Profit and Loss"
      query={query}
      companyLabel={active?.label ?? ""}
      dateLine={dateLine}
      receivedAt={answer.receivedAt}
      updating={answer.loading && report !== null}
      columnCount={drilled === null ? columnLabels.length : 1}
      treeControls={drilled !== null ? null : { onExpandAll: collapsed.expandAll, onCollapseAll: () => collapsed.collapse(blockKeys(blocks)) }}
      filters={<StatementFilterFields filters={filters} onChange={(next) => replaceReportQuery(PATH, statementQuery(next))} />}
    >
      <ReportBody
        columnCount={columnLabels.length}
        answer={answer}
        nodeUrl={active?.nodeUrl ?? ""}
        limitNote={drilled === null ? limitNote : null}
        roundedNote={report !== null && !report.showAddedTotals ? "The node rounded some figures once, so the totals are left out: adding rounded figures up could be off. Net Income is the node's own." : null}
      >
        {report === null ? null : drill !== null && drilled !== null ? (
          <ReportDrillDown
            reportTitle="Profit and Loss"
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
    </ReportFrame>
  );
}
