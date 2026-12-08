"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { ReportBody } from "@/components/reports/report-body";
import { ReportDrillDown } from "@/components/reports/report-drill-down";
import { replaceReportQuery } from "@/components/reports/report-filters";
import { StatementFilterFields } from "@/components/reports/statement-filter-fields";
import { ReportFrame } from "@/components/reports/report-frame";
import { ReportTable, blocksWithChange, blockKeys, findSectionBlock, type ReportBlock } from "@/components/reports/report-table";
import { IncomeStatementFiguresFragmentDoc, type IncomeStatementFiguresFragment } from "@/graphql/generated/ledger/profit-and-loss";
import { useCompanies } from "@/lib/companies/use-companies";
import { aliasedAnswers, aliasedRequests, type AliasedField } from "@/lib/gl-node/aliased-requests";
import { useLedgerQueries } from "@/lib/gl-node/use-ledger-query";
import { parentNames } from "@/lib/reports/account-tree";
import { profitAndLossReport, type ProfitAndLossReport } from "@/lib/reports/profit-and-loss";
import { profitAndLossColumns, readStatementFilters, statementQuery } from "@/lib/reports/statement-columns";
import { CHANGE_COLUMN_LABELS } from "@/lib/reports/change-columns";
import { useCollapsedNames } from "@/lib/reports/use-collapsed-names";

const PATH = "/app/reports/profit-loss";

const INCOME_STATEMENT: AliasedField<IncomeStatementFiguresFragment> = {
  operationName: "ProfitAndLossColumns",
  field: "incomeStatement",
  fragment: IncomeStatementFiguresFragmentDoc,
  arguments: [{ name: "from", type: "Date!" }, { name: "to", type: "Date!" }]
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
  const filters = readStatementFilters(new URLSearchParams(searchParameters.toString()));
  const query = statementQuery(filters);
  const asked = { query, ...profitAndLossColumns(filters) };
  const answer = useLedgerQueries(aliasedRequests(INCOME_STATEMENT, asked.columns), asked);
  // The columns of the answer shown: while new ones load, the last answer stays under its own headings.
  const shown = answer.askedWith ?? asked;
  const { columns, labels: answerLabels, dateLine, compared } = shown;
  // A comparison is followed by its change columns, from the two answers of one response.
  const columnLabels = compared ? [...answerLabels, ...CHANGE_COLUMN_LABELS] : answerLabels;
  const report = answer.data ? profitAndLossReport(aliasedAnswers<IncomeStatementFiguresFragment>(answer.data)) : null;
  const statementBlocks = report ? profitAndLossBlocks(report) : [];
  const blocks = report && compared ? blocksWithChange(statementBlocks, report.showAddedTotals) : statementBlocks;
  const collapsed = useCollapsedNames();
  // The section drilled into, and the filters it was opened under: a new filter shows the summary again.
  const [drill, setDrill] = useState<{ query: string; sectionKey: string; columnIndex: number } | null>(null);
  const drilled = drill !== null && drill.query === query && shown.query === query && report !== null ? findSectionBlock(blocks, drill.sectionKey) : null;
  const accountParents = report ? [report.income, report.expenses].flatMap((section) => parentNames(section.nodes)) : [];

  return (
    <ReportFrame
      report="profit-and-loss"
      title="Profit and Loss"
      query={query}
      companyLabel={active?.label ?? ""}
      dateLine={dateLine}
      receivedAt={answer.receivedAt}
      updating={answer.loading && report !== null}
      treeControls={drilled !== null ? null : { onExpandAll: collapsed.expandAll, onCollapseAll: () => collapsed.collapse([...blockKeys(blocks), ...accountParents]) }}
      filters={<StatementFilterFields filters={filters} onChange={(next) => replaceReportQuery(PATH, statementQuery(next))} />}
    >
      <ReportBody
        columnCount={columnLabels.length}
        answer={answer}
        nodeUrl={active?.nodeUrl ?? ""}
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
          />
        )}
      </ReportBody>
    </ReportFrame>
  );
}
