"use client";

import { Search } from "lucide-react";
import dynamic from "next/dynamic";
import { useState, type ReactNode } from "react";

import { PageHeader } from "@/components/layout/page-header";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { COLUMN_LINES, useColumnResize } from "@/components/ui/column-resize";
import { FilterSelect } from "@/components/ui/filter-select";
import { InputField } from "@/components/ui/input-field";
import { RetryButton } from "@/components/ui/retry-button";
import { useToast } from "@/components/ui/toast/toast-context";
import { replaceAddressQuery, useAddressQuery } from "@/lib/browser/address-query";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { useAllows } from "@/lib/companies/use-key-holder";
import { useLedgerLoad } from "@/lib/gl-node/use-ledger-load";
import { sendLedgerRequests } from "@/lib/gl-node/use-ledger-query";
import { choiceParameter, joinParameters, readChoice, textParameter } from "@/lib/navigation/list-address";
import { loadProjects } from "@/lib/projects/load-projects";
import { PROJECT_STATUSES, filterProjects, statusLabel, type Project, type ProjectStatus } from "@/lib/projects/projects";

// The panel opens on a click, so its code waits for one (the performance skill).
const ProjectPanel = dynamic(() => import("@/components/projects/project-panel").then((loaded) => loaded.ProjectPanel), { ssr: false });

const PATH = "/app/projects";
const STATUS_CHOICES: readonly (ProjectStatus | "")[] = ["", ...PROJECT_STATUSES.map((status) => status.value)];
const STATUS_BADGES: Record<ProjectStatus, BadgeVariant> = { "not-started": "neutral", "in-progress": "info", completed: "success" };

const HEADER_CELL = "relative h-12 overflow-hidden text-ellipsis whitespace-nowrap px-[10px] py-0 text-left text-[15px] font-semibold";
const CELL = "px-[10px] py-2.5 align-middle text-sm leading-[21px]";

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
 * write adds and edits them.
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
  const show = (nextSearch: string, nextStatus: ProjectStatus | "") => replaceAddressQuery(PATH, joinParameters(textParameter("search", nextSearch), choiceParameter("status", nextStatus, "")));
  const [panel, setPanel] = useState<{ project: Project | null } | null>(null);
  // Each heading's right edge resizes its column; Name takes what's left. Without a key that writes there's no Action.
  const columnCount = canWrite ? 3 : 2;
  const columns = useColumnResize(canWrite ? "projects" : "projects-read", columnCount, 0);
  const projects = answer.data;
  const shown = projects === null ? [] : filterProjects(projects, search, status);
  const describe = (error: unknown) => connectionErrorMessage(error, active?.nodeUrl ?? "");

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

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative w-[246px] max-w-full">
          <InputField aria-label="Filter by name" placeholder="Filter by name" value={search} onChange={(event) => show(event.target.value, status)} className="h-9 pl-10" />
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-icon-secondary)]" aria-hidden="true" />
        </div>
        <FilterSelect label="Filter by status" value={status} onChange={(value) => show(search, value as ProjectStatus | "")} className="w-44">
          <option value="">All</option>
          {PROJECT_STATUSES.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.label}
            </option>
          ))}
        </FilterSelect>
      </div>

      <div className="overflow-x-auto">
        <table style={columns.tableStyle} className={`${COLUMN_LINES} w-full min-w-[560px] table-fixed border-collapse`}>
          <colgroup>
            <col style={columns.columnStyle(0)} />
            <col style={columns.columnStyle(1, { width: "160px" })} />
            {canWrite ? <col style={columns.columnStyle(2, { width: "110px" })} /> : null}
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
              {canWrite ? (
                <th className={`${HEADER_CELL} text-right`}>
                  Action
                  {columns.handle(2, "Action")}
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
              shown.map((project) => (
                <tr key={project.identifier} className="border-t border-[var(--color-table-divider)] hover:bg-[var(--color-table-row-hover)]">
                  <td className={`${CELL} truncate text-[var(--color-text-global)]`} title={project.name}>
                    {project.name}
                  </td>
                  <td className={CELL}>
                    <Badge variant={STATUS_BADGES[project.status]}>{statusLabel(project.status)}</Badge>
                  </td>
                  {canWrite ? (
                    <td className={`${CELL} text-right`}>
                      <button type="button" onClick={() => setPanel({ project })} aria-label={`Edit ${project.name}`} className="font-medium text-[var(--color-link-text)] hover:underline">
                        Edit
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))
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
