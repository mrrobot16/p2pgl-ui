import type { ByProjectQuery } from "@/graphql/generated/ledger/by-project";
import type { AccountNames } from "@/lib/accounts/account-display";
import type { AccountTypes } from "@/lib/accounts/account-type-lookup";
import { PROJECT_PARAMETER, projectName, type Project } from "@/lib/projects/projects";
import { profitAndLossReport, type IncomeStatementColumn, type ProfitAndLossReport } from "@/lib/reports/profit-and-loss";

/** What the lines without a project are headed, after every project's column. */
export const NO_PROJECT_LABEL = "No project";

/** The *Project* box's first choice, and its value: every project side by side. */
export const ALL_PROJECTS = { value: "", label: "All projects" } as const;

/** The most projects side by side: with *No project* and *Total*, as many columns as a statement by periods has. */
export const MAXIMUM_PROJECT_COLUMNS = 118;

/** A column: a project's id, null for the lines with none, or `total` for the period's own statement. */
export type ProjectColumn = { key: string; label: string } & ({ kind: "project"; project: string | null } | { kind: "total" });

export type ByProjectReport = {
  columns: readonly ProjectColumn[];
  /** The Profit and Loss, a column for each of `columns`: each one's totals add up that column's rows, and its Net Income is gl-node's. */
  statement: ProfitAndLossReport;
  /** Said when the period has more projects than are shown side by side. */
  limitNote: string | null;
};

type GroupedAnswer = ByProjectQuery["groupedIncomeStatement"];

/** A column with nothing in it: no line of the period is without a project. */
const NOTHING: IncomeStatementColumn = { income: [], expenses: [], net: [], exact: true };

/** The groups with a project, by the name each shows (an id with no project behind it shows as the id), then by id. */
function namedGroups(answer: GroupedAnswer, projects: readonly Project[]) {
  return answer.groups
    .flatMap((group) => (group.value === null ? [] : [{ group, project: group.value, label: projectName(projects, group.value) }]))
    .sort((first, second) => first.label.localeCompare(second.label, "en-US", { numeric: true }) || first.project.localeCompare(second.project));
}

/**
 * *Profit and Loss by Project* (docs/parity/projects.md, part 3). With
 * every project: a column for each one with income or an expense in the
 * period, by name, then *No project* and *Total* (gl-node's statement for
 * the period, never the columns added up). With one `chosen`: its column
 * alone, or null when it has nothing in the period.
 */
export function byProjectReport(answer: GroupedAnswer, projects: readonly Project[], chosen: string, types: AccountTypes, names: AccountNames): ByProjectReport | null {
  const named = namedGroups(answer, projects);
  if (chosen !== ALL_PROJECTS.value) {
    const found = named.find((each) => each.project === chosen);
    if (!found) return null;
    return { columns: [{ kind: "project", key: `project:${found.project}`, project: found.project, label: found.label }], statement: profitAndLossReport([found.group], types, names), limitNote: null };
  }
  const shown = named.slice(0, MAXIMUM_PROJECT_COLUMNS);
  const withoutProject = answer.groups.find((group) => group.value === null) ?? NOTHING;
  return {
    columns: [
      ...shown.map(({ project, label }): ProjectColumn => ({ kind: "project", key: `project:${project}`, project, label })),
      { kind: "project", key: "none", project: null, label: NO_PROJECT_LABEL },
      { kind: "total", key: "total", label: "Total" }
    ],
    statement: profitAndLossReport([...shown.map(({ group }) => group), withoutProject, answer.total], types, names),
    limitNote:
      named.length > MAXIMUM_PROJECT_COLUMNS
        ? `Showing the first ${MAXIMUM_PROJECT_COLUMNS} of ${named.length.toLocaleString("en-US")} projects, by name. Total covers them all. Choose one in Project to see it on its own.`
        : null
  };
}

/**
 * The *Project* box's choices after *All projects*: every project by name,
 * completed ones too, then the ids the period's lines carry with no
 * project behind them, and `chosen` when it's none of those (so the box
 * shows what the address asks for).
 */
export function reportProjectChoices(projects: readonly Project[], answer: GroupedAnswer | null, chosen: string): { value: string; label: string }[] {
  const known = new Set(projects.map((project) => project.identifier));
  const carried = (answer?.groups ?? []).flatMap((group) => (group.value !== null && !known.has(group.value) ? [group.value] : [])).sort();
  const unlisted = chosen !== ALL_PROJECTS.value && !known.has(chosen) && !carried.includes(chosen) ? [chosen] : [];
  return [...projects.map((project) => ({ value: project.identifier, label: project.name })), ...[...carried, ...unlisted].map((identifier) => ({ value: identifier, label: identifier }))];
}

/** The address's query for the report on one project (none for *All projects*). */
export function projectQuery(chosen: string): string {
  return chosen === ALL_PROJECTS.value ? "" : new URLSearchParams({ [PROJECT_PARAMETER]: chosen }).toString();
}
