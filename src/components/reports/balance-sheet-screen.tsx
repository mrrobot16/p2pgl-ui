"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { ReportBody } from "@/components/reports/report-body";
import { replaceReportQuery } from "@/components/reports/report-filters";
import { StatementFilterFields } from "@/components/reports/statement-filter-fields";
import { ReportFrame } from "@/components/reports/report-frame";
import { ReportTable, blocksWithChange, blockKeys, findSectionBlock, type ReportBlock, type SectionBlock } from "@/components/reports/report-table";
import { BalanceSheetDocument } from "@/graphql/generated/ledger/balance-sheet";
import { useCompanies } from "@/lib/companies/use-companies";
import { useLedgerQuery } from "@/lib/gl-node/use-ledger-query";
import { accountTypes } from "@/lib/accounts/account-type-lookup";
import type { AccountGroup, GroupedSection } from "@/lib/reports/account-groups";
import type { ReportSection } from "@/lib/reports/account-tree";
import { balanceSheetReport, type BalanceSheetReport } from "@/lib/reports/balance-sheet";
import { balanceSheetColumns, readStatementFilters, statementQuery } from "@/lib/reports/statement-columns";
import { CHANGE_COLUMN_LABELS } from "@/lib/reports/change-columns";
import { useCollapsedNames } from "@/lib/reports/use-collapsed-names";
import { accountNames } from "@/lib/accounts/account-display";

// Loaded when a figure is clicked: the report stays within its first-load budget.
const ReportDrillDown = dynamic(() => import("@/components/reports/report-drill-down").then((loaded) => loaded.ReportDrillDown), { ssr: false });

const PATH = "/app/reports/balance-sheet";

function sectionBlock(section: ReportSection, sign: 1 | -1, total = section.total): SectionBlock {
  return { kind: "section", key: section.root, label: section.root, nodes: section.nodes, total, sign };
}

function groupBlock(group: AccountGroup, sign: 1 | -1): SectionBlock {
  return { kind: "section", key: group.key, label: group.label, groups: group.groups.map((inner) => groupBlock(inner, sign)), nodes: group.nodes, total: group.total, sign };
}

function groupedBlock(section: GroupedSection, sign: 1 | -1): SectionBlock {
  return { ...sectionBlock(section, sign), groups: section.groups.map((group) => groupBlock(group, sign)) };
}

/**
 * The statement's layout: Assets; then Liabilities and Equity, holding
 * Liabilities and Equity (its accounts, then the Net Income row). Assets
 * and Liabilities hold QuickBooks' groups, then the accounts with no type
 * (docs/parity/report-sections.md). Liabilities and Equity are stored negative and shown
 * positive.
 */
function balanceSheetBlocks(report: BalanceSheetReport): ReportBlock[] {
  const equity: SectionBlock = {
    ...sectionBlock(report.equity, -1, report.totalEquity),
    // Retained Earnings shows once a fiscal year start splits it out (and a year has closed).
    extraRows: [
      ...(report.retainedEarnings.some((figures) => figures.length > 0) ? [{ key: "retained-earnings", label: "Retained Earnings", figures: report.retainedEarnings }] : []),
      { key: "net-income", label: "Net Income", figures: report.netIncome }
    ]
  };
  return [
    groupedBlock(report.assets, 1),
    { kind: "group", key: "liabilities-and-equity", label: "Liabilities and Equity", sections: [groupedBlock(report.liabilities, -1), equity], total: report.totalLiabilitiesAndEquity, sign: -1 }
  ];
}

export function BalanceSheetScreen() {
  // useSearchParams needs a boundary in a static export.
  return (
    <Suspense fallback={null}>
      <BalanceSheetContent />
    </Suspense>
  );
}

function BalanceSheetContent() {
  const searchParameters = useSearchParams();
  const { active } = useCompanies();
  const filters = readStatementFilters(new URLSearchParams(searchParameters.toString()));
  const query = statementQuery(filters);
  const asked = { query, ...balanceSheetColumns(filters) };
  // Every column in one question, so all of them come from one state of the books.
  const answer = useLedgerQuery(BalanceSheetDocument, { dates: asked.columns.map((column) => column.at) }, asked);
  // The columns of the answer shown: while new ones load, the last answer stays under its own headings.
  const shown = answer.askedWith ?? asked;
  const { columns, labels: answerLabels, dateLine, compared, limitNote } = shown;
  // A comparison is followed by its change columns, from the two answers of one response.
  const columnLabels = compared ? [...answerLabels, ...CHANGE_COLUMN_LABELS] : answerLabels;
  const report = answer.data ? balanceSheetReport(answer.data.balanceSheets, accountTypes(answer.data.accounts), accountNames(answer.data.accounts)) : null;
  const statementBlocks = report ? balanceSheetBlocks(report) : [];
  const blocks = report && compared ? blocksWithChange(statementBlocks, report.showAddedTotals) : statementBlocks;
  const collapsed = useCollapsedNames();
  // The section drilled into, and the filters it was opened under: a new filter shows the summary again.
  const [drill, setDrill] = useState<{ query: string; sectionKey: string; columnIndex: number } | null>(null);
  const drilled = drill !== null && drill.query === query && shown.query === query && report !== null ? findSectionBlock(blocks, drill.sectionKey) : null;

  return (
    <ReportFrame
      report="balance-sheet"
      title="Balance Sheet"
      query={query}
      companyLabel={active?.label ?? ""}
      dateLine={dateLine}
      receivedAt={answer.receivedAt}
      updating={answer.loading && report !== null}
      columnCount={drilled === null ? columnLabels.length : 1}
      treeControls={drilled !== null ? null : { onExpandAll: collapsed.expandAll, onCollapseAll: () => collapsed.collapse(blockKeys(blocks)) }}
      filters={<StatementFilterFields filters={filters} onChange={(next) => replaceReportQuery(PATH, statementQuery(next))} />}
    >
      <ReportBody columnCount={columnLabels.length} answer={answer} nodeUrl={active?.nodeUrl ?? ""} limitNote={drilled === null ? limitNote : null} roundedNote={report !== null && !report.showAddedTotals ? "The node rounded some figures once, so the totals are left out: adding rounded figures up could be off." : null}>
        {report === null ? null : drill !== null && drilled !== null ? (
          <ReportDrillDown
            reportTitle="Balance Sheet"
            section={drilled}
            columnIndex={drill.columnIndex}
            columnLabel={columnLabels.length > 1 ? columnLabels[drill.columnIndex] : null}
            range={{ from: null, to: columns[drill.columnIndex].at }}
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
            wide={columnLabels.length > 1 ? { totalLast: false } : null}
          />
        )}
      </ReportBody>
    </ReportFrame>
  );
}
