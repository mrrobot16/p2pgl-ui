"use client";

import { Search } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState, type ReactNode } from "react";

import { PageHeader } from "@/components/layout/page-header";
import { FilterSelect, PeriodFilters } from "@/components/reports/report-filters";
import { Figures } from "@/components/reports/report-figures";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { COLUMN_LINES, useColumnResize } from "@/components/ui/column-resize";
import { InputField } from "@/components/ui/input-field";
import { RetryButton } from "@/components/ui/retry-button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast/toast-context";
import { replaceAddressQuery, useAddressQuery } from "@/lib/browser/address-query";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { useAllows } from "@/lib/companies/use-key-holder";
import { useLedgerLoad } from "@/lib/gl-node/use-ledger-load";
import { ProjectFiguresDocument, type ProjectFiguresQuery } from "@/graphql/generated/ledger/projects";
import { sendLedgerRequests, useLedgerQueries } from "@/lib/gl-node/use-ledger-query";
import type { Amounts } from "@/lib/money/amounts";
import { choiceParameter, joinParameters, readChoice, textParameter } from "@/lib/navigation/list-address";
import { loadProjects } from "@/lib/projects/load-projects";
import { NO_FIGURES, PROJECT_PERIOD_CHOICES, projectFigures, projectReportAddress } from "@/lib/projects/project-figures";
import { PROJECT_STATUSES, filterProjects, statusLabel, type Project, type ProjectStatus } from "@/lib/projects/projects";
import { EARLIEST_DATE, LATEST_DATE, endsBeforeItStarts, periodQuery, readPeriodFilter, type PeriodFilter } from "@/lib/reports/report-period";

// The panel opens on a click, so its code waits for one (the performance skill).
const ProjectPanel = dynamic(() => import("@/components/projects/project-panel").then((loaded) => loaded.ProjectPanel), { ssr: false });

const PATH = "/app/projects";
const STATUS_CHOICES: readonly (ProjectStatus | "")[] = ["", ...PROJECT_STATUSES.map((status) => status.value)];
const STATUS_OPTIONS: readonly { value: ProjectStatus | ""; label: string }[] = [{ value: "", label: "All" }, ...PROJECT_STATUSES];
const FIGURE_HEADINGS = ["Income", "Expenses", "Profit"] as const;
const STATUS_BADGES: Record<ProjectStatus, BadgeVariant> = { "not-started": "neutral", "in-progress": "info", completed: "success" };

const HEADER_CELL = "relative h-12 overflow-hidden text-ellipsis whitespace-nowrap px-[10px] py-0 text-left text-[15px] font-semibold";
const CELL = "px-[10px] py-2.5 align-middle text-sm leading-[21px]";
const FIGURE_CELL = `${CELL} text-right tabular-nums text-[var(--color-text-primary)]`;

/**
 * One of a project's figures: a placeholder until the figures are in,
 * nothing when they can't be shown (they failed, or gl-node rounded one of
 * the rows a total adds up), else the amounts, `0.00` for none. Dimmed
 * while another period's are on their way.
 */
function FigureCell({ amounts, updating }: { amounts: Amounts | null | undefined; updating: boolean }) {
  return (
    <td className={`${FIGURE_CELL} ${updating ? "opacity-60" : ""}`}>
      {amounts === undefined ? <Skeleton className="ml-auto h-3.5 w-16 rounded" /> : amounts === null ? null : <Figures amounts={amounts} sign={1} total />}
    </td>
  );
}

function BodyMessage({ columnCount, children }: { columnCount: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={columnCount} className="px-3 py-6 text-center text-sm text-[var(--color-text-primary)]">
        {children}
      </td>
    </tr>
  );
}

/**
 * Accounting › Projects (docs/parity/projects.md): the company's projects
 * and their status, from its own records in the books; a key that can
 * write adds and edits them. Each one's income, expenses and profit for
 * the *Report period* fill in from a request of their own, sent with the
 * names' (the maintainer's exception to one request per screen), and its
 * name opens the report by project on it.
 */
export function ProjectsScreen() {
  const { active } = useCompanies();
  const canWrite = useAllows()("writeRecord");
  const { toast } = useToast();
  const answer = useLedgerLoad(loadProjects, "projects");
  // The search and the status in the address, so the list comes back as it was left (docs/parity/app-shell.md).
  const address = useAddressQuery();
  const search = address.get("search") ?? "";
  const status = readChoice<ProjectStatus | "">(address, "status", STATUS_CHOICES, "");
  const period = readPeriodFilter(address, new Date(), PROJECT_PERIOD_CHOICES);
  const show = (nextSearch: string, nextStatus: ProjectStatus | "", nextPeriod: PeriodFilter) =>
    replaceAddressQuery(PATH, joinParameters(periodQuery(nextPeriod, PROJECT_PERIOD_CHOICES), choiceParameter("status", nextStatus, ""), textParameter("search", nextSearch)));
  const [panel, setPanel] = useState<{ project: Project | null } | null>(null);
  // Each heading's right edge resizes its column; Name takes what's left. Without a key that writes there's no Action.
  const columnCount = canWrite ? 6 : 5;
  const columns = useColumnResize(canWrite ? "projects-figures" : "projects-figures-read", columnCount, 0);
  const projects = answer.data;
  const shown = projects === null ? [] : filterProjects(projects, search, status);
  const describe = (error: unknown) => connectionErrorMessage(error, active?.nodeUrl ?? "");
  // The figures: gl-node refuses a range that ends before it starts, so none is asked for one.
  const inverted = endsBeforeItStarts(period.range);
  const range = { from: period.range.from ?? EARLIEST_DATE, to: period.range.to ?? LATEST_DATE };
  const figuresAnswer = useLedgerQueries(inverted ? [] : [{ operation: ProjectFiguresDocument.toString(), variables: range }]);
  const figuresData = inverted ? null : ((figuresAnswer.data?.[0] as ProjectFiguresQuery | undefined) ?? null);
  const figures = figuresData === null ? null : projectFigures(figuresData.groupedIncomeStatement.groups);
  const figuresFailed = inverted || figuresAnswer.error !== null;
  // Undefined while they load; null where there's none to show.
  const figuresOf = (project: Project) => (figures !== null ? (figures.get(project.identifier) ?? NO_FIGURES) : figuresFailed ? null : undefined);
  const updating = figures !== null && figuresAnswer.loading;
  const rounded = figures !== null && shown.some((project) => figures.get(project.identifier)?.income === null);

  return (
    <>
      <PageHeader
        section="Accounting"
        title="Projects"
        actions={
          canWrite ? (
            <Button variant="primary" onClick={() => setPanel({ project: null })} disabled={projects === null}>
              New project
            </Button>
          ) : null
        }
      />

      {/* The Transactions list's row of filters: the period the figures are for, then what the list shows. */}
      <div className="mb-4 flex flex-wrap items-end gap-5">
        <PeriodFilters filter={period} choices={PROJECT_PERIOD_CHOICES} onChange={(next) => show(search, status, next)} />
        <FilterSelect label="Status" value={status} options={STATUS_OPTIONS} onChange={(next) => show(search, next, period)} width="w-40" />
        <div className="relative w-[246px] max-w-full">
          <InputField aria-label="Filter by name" placeholder="Filter by name" value={search} onChange={(event) => show(event.target.value, status, period)} size="sm" className="pl-9" />
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-icon-secondary)]" aria-hidden="true" />
        </div>
      </div>

      {inverted ? (
        <p role="alert" className="mb-4 text-sm text-[var(--color-text-primary)]">
          From is after To. Choose an earlier From date to see the figures.
        </p>
      ) : figuresAnswer.error !== null ? (
        <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 text-sm text-[var(--color-negative)]">
          {`The figures couldn't be loaded. ${describe(figuresAnswer.error)}`}
          <RetryButton error={figuresAnswer.error} onRetry={figuresAnswer.retry} />
        </div>
      ) : rounded ? (
        <p role="note" className="mb-4 text-sm text-[var(--color-text-primary)]">
          The node rounded some figures once, so the income and expenses they&apos;re in are left out: adding rounded figures up could be off. Profit is the node&apos;s own.
        </p>
      ) : null}

      <div className="overflow-x-auto">
        <table style={columns.tableStyle} className={`${COLUMN_LINES} w-full min-w-[860px] table-fixed border-collapse`}>
          <colgroup>
            <col style={columns.columnStyle(0)} />
            <col style={columns.columnStyle(1, { width: "150px" })} />
            {FIGURE_HEADINGS.map((heading, index) => (
              <col key={heading} style={columns.columnStyle(index + 2, { width: "140px" })} />
            ))}
            {canWrite ? <col style={columns.columnStyle(5, { width: "100px" })} /> : null}
          </colgroup>
          <thead className="text-[var(--color-text-global)]">
            <tr className="border-b border-[var(--color-table-divider-strong)]">
              <th className={HEADER_CELL}>
                Name
                {columns.handle(0, "Name")}
              </th>
              <th className={HEADER_CELL}>
                Status
                {columns.handle(1, "Status")}
              </th>
              {FIGURE_HEADINGS.map((heading, index) => (
                <th key={heading} className={`${HEADER_CELL} text-right`}>
                  {heading}
                  {columns.handle(index + 2, heading)}
                </th>
              ))}
              {canWrite ? (
                <th className={`${HEADER_CELL} text-right`}>
                  Action
                  {columns.handle(5, "Action")}
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {answer.error !== null ? (
              <BodyMessage columnCount={columnCount}>
                <span role="alert" className="flex flex-col items-center gap-3 text-[var(--color-negative)]">
                  {describe(answer.error)}
                  <RetryButton error={answer.error} onRetry={answer.retry} />
                </span>
              </BodyMessage>
            ) : projects === null ? (
              <BodyMessage columnCount={columnCount}>
                <span role="status">Loading…</span>
              </BodyMessage>
            ) : shown.length === 0 ? (
              <BodyMessage columnCount={columnCount}>{projects.length === 0 ? "No projects yet." : "No projects match."}</BodyMessage>
            ) : (
              shown.map((project) => {
                const own = figuresOf(project);
                return (
                  <tr key={project.identifier} className="border-t border-[var(--color-table-divider)] hover:bg-[var(--color-table-row-hover)]">
                    <td className={`${CELL} truncate text-[var(--color-text-global)]`} title={project.name}>
                      <Link href={projectReportAddress(project.identifier, period)} aria-label={`${project.name}: Profit and Loss by Project`} className="hover:text-[var(--color-link-text)] hover:underline">
                        {project.name}
                      </Link>
                    </td>
                    <td className={CELL}>
                      <Badge variant={STATUS_BADGES[project.status]}>{statusLabel(project.status)}</Badge>
                    </td>
                    <FigureCell amounts={own === undefined || own === null ? own : own.income} updating={updating} />
                    <FigureCell amounts={own === undefined || own === null ? own : own.expenses} updating={updating} />
                    <FigureCell amounts={own === undefined || own === null ? own : own.profit} updating={updating} />
                    {canWrite ? (
                      <td className={`${CELL} text-right`}>
                        <button type="button" onClick={() => setPanel({ project })} aria-label={`Edit ${project.name}`} className="font-medium text-[var(--color-link-text)] hover:underline">
                          Edit
                        </button>
                      </td>
                    ) : null}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {panel !== null && projects !== null ? (
        <ProjectPanel
          key={panel.project?.identifier ?? ""}
          project={panel.project}
          projects={projects}
          send={async (operation, variables) => {
            if (!active) throw new Error("No company is open.");
            await sendLedgerRequests(active, [{ operation, variables }], new AbortController().signal);
          }}
          describe={describe}
          onClose={() => setPanel(null)}
          onSaved={(message) => {
            setPanel(null);
            toast({ variant: "success", title: message });
            answer.retry();
          }}
        />
      ) : null}
    </>
  );
}
