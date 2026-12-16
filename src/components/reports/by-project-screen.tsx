"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { profitAndLossBlocks } from "@/components/reports/profit-and-loss-blocks";
import { ReportBody } from "@/components/reports/report-body";
import { FilterSelect, PeriodFilters, replaceReportQuery } from "@/components/reports/report-filters";
import { ReportFrame } from "@/components/reports/report-frame";
import { ReportTable, blockKeys, findSectionBlock } from "@/components/reports/report-table";
import { ByProjectDocument, type ByProjectQuery } from "@/graphql/generated/ledger/by-project";
import { accountNames } from "@/lib/accounts/account-display";
import { accountTypes } from "@/lib/accounts/account-type-lookup";
import { useCompanies } from "@/lib/companies/use-companies";
import { GlNodeError } from "@/lib/gl-node/client";
import { joinParameters } from "@/lib/navigation/list-address";
import { useLedgerQueries } from "@/lib/gl-node/use-ledger-query";
import { PROJECT_PARAMETER, projectName } from "@/lib/projects/projects";
import { useProjectList } from "@/lib/projects/use-project-list";
import { ALL_PROJECTS, byProjectReport, projectQuery, reportProjectChoices } from "@/lib/reports/by-project";
import { formatDateRange } from "@/lib/reports/dates";
import { EARLIEST_DATE, LATEST_DATE, endsBeforeItStarts, periodQuery, readPeriodFilter } from "@/lib/reports/report-period";
import { useCollapsedNames } from "@/lib/reports/use-collapsed-names";

// Loaded when a figure is clicked: the report stays within its first-load budget.
const ReportDrillDown = dynamic(() => import("@/components/reports/report-drill-down").then((loaded) => loaded.ReportDrillDown), { ssr: false });

const PATH = "/app/reports/by-project";
const TITLE = "By Project";

/** gl-node refuses a period whose lines carry more than 1,000 projects. */
function hasTooManyProjects(error: unknown): boolean {
  return error instanceof GlNodeError && error.code === "TOO_MANY_GROUPS";
}

export function ByProjectScreen() {
  // useSearchParams needs a boundary in a static export.
  return (
    <Suspense fallback={null}>
      <ByProjectContent />
    </Suspense>
  );
}

/**
 * Profit and Loss by Project (docs/parity/projects.md, part 3; gl-node
 * 0.10.0): the Profit and Loss with a column for each project that has
 * income or an expense in the period, then *No project* and *Total*; or,
 * with one chosen in *Project*, that project's alone. A figure opens the
 * lines behind it. One request.
 */
function ByProjectContent() {
  const searchParameters = useSearchParams();
  const { active } = useCompanies();
  const parameters = new URLSearchParams(searchParameters.toString());
  const filter = readPeriodFilter(parameters);
  const chosen = parameters.get(PROJECT_PARAMETER) ?? ALL_PROJECTS.value;
  const period = periodQuery(filter);
  const query = joinParameters(period, projectQuery(chosen));
  const { from, to } = filter.range;
  const range = { from: from ?? EARLIEST_DATE, to: to ?? LATEST_DATE };
  // gl-node refuses such a range: nothing is asked, and the card says why.
  const inverted = endsBeforeItStarts(filter.range);
  const asked = { period, range, dateLine: formatDateRange(from, to) };
  const sent = useLedgerQueries(inverted ? [] : [{ operation: ByProjectDocument.toString(), variables: range }], asked);
  const data = inverted ? null : ((sent.data?.[0] as ByProjectQuery | undefined) ?? null);
  const answer = { ...sent, data };
  // While a new period loads, the last answer stays under its own dates.
  const shown = data === null ? asked : (sent.askedWith ?? asked);
  const projects = useProjectList(data?.records ?? null);
  const report = data && projects ? byProjectReport(data.groupedIncomeStatement, projects, chosen, accountTypes(data.accounts), accountNames(data.accounts)) : null;
  const blocks = report ? profitAndLossBlocks(report.statement) : [];
  const columnLabels = report ? report.columns.map((column) => column.label) : ["Total"];
  const refusal = inverted ? "From is after To. Choose an earlier From date." : hasTooManyProjects(answer.error) ? "This period has too many projects to show. Choose a shorter period." : null;
  const collapsed = useCollapsedNames();
  // The section drilled into, and the filters it was opened under: a new filter shows the summary again.
  const [drill, setDrill] = useState<{ query: string; sectionKey: string; columnKey: string } | null>(null);
  const current = drill !== null && drill.query === query && shown.period === period && report !== null ? drill : null;
  const drilledColumn = current === null || report === null ? -1 : report.columns.findIndex((column) => column.key === current.columnKey);
  const drilledSection = current !== null && drilledColumn !== -1 ? findSectionBlock(blocks, current.sectionKey) : null;
  const drilled = report !== null && drilledSection !== null ? { section: drilledSection, index: drilledColumn, column: report.columns[drilledColumn] } : null;
  const show = (nextPeriod: string, nextProject: string) => replaceReportQuery(PATH, joinParameters(nextPeriod, projectQuery(nextProject)));

  return (
    <ReportFrame
      report="by-project"
      title={TITLE}
      heading="Profit and Loss by Project"
      // The tabs carry the period to the other reports, never the project.
      query={period}
      companyLabel={active?.label ?? ""}
      dateLine={shown.dateLine}
      receivedAt={data === null ? null : answer.receivedAt}
      updating={answer.loading && data !== null}
      columnCount={drilled === null ? columnLabels.length : 1}
      treeControls={drilled !== null || report === null ? null : { onExpandAll: collapsed.expandAll, onCollapseAll: () => collapsed.collapse(blockKeys(blocks)) }}
      filters={
        <>
          <PeriodFilters filter={filter} onChange={(next) => show(periodQuery(next), chosen)} />
          <FilterSelect label="Project" value={chosen} options={[ALL_PROJECTS, ...reportProjectChoices(projects ?? [], data?.groupedIncomeStatement ?? null, chosen)]} onChange={(next) => show(period, next)} width="w-56" />
        </>
      }
    >
      {refusal !== null ? (
        <p role="alert" className="py-8 text-center text-sm text-[var(--color-text-primary)]">
          {refusal}
        </p>
      ) : (
        <ReportBody
          columnCount={columnLabels.length}
          answer={answer}
          nodeUrl={active?.nodeUrl ?? ""}
          limitNote={drilled === null ? (report?.limitNote ?? null) : null}
          roundedNote={report !== null && !report.statement.showAddedTotals ? "The node rounded some figures once, so the totals are left out: adding rounded figures up could be off. Net Income is the node's own." : null}
        >
          {data === null || projects === null ? null : report === null ? (
            <p className="py-6 text-center text-sm text-[var(--color-text-disabled)]">{`No income or expenses for ${projectName(projects, chosen)} in this period.`}</p>
          ) : drilled !== null ? (
            <ReportDrillDown
              reportTitle={TITLE}
              section={drilled.section}
              columnIndex={drilled.index}
              columnLabel={drilled.column.label}
              range={shown.range}
              showTotals={report.statement.showAddedTotals}
              // *Total* lists every line; a project's column, or *No project*, only its own.
              project={drilled.column.kind === "project" ? drilled.column.project : undefined}
              nodeUrl={active?.nodeUrl ?? ""}
              onBack={() => setDrill(null)}
            />
          ) : (
            <ReportTable
              columnLabels={columnLabels}
              blocks={blocks}
              showTotals={report.statement.showAddedTotals}
              collapsedNames={collapsed.names}
              onToggle={collapsed.toggle}
              onDrill={(sectionKey, columnIndex) => setDrill({ query, sectionKey, columnKey: report.columns[columnIndex].key })}
              wide={columnLabels.length > 1 ? { totalLast: true } : null}
            />
          )}
        </ReportBody>
      )}
    </ReportFrame>
  );
}
