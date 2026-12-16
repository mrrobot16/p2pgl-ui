/**
 * A company's projects (docs/parity/projects.md), kept in its books as the
 * UI's own records: each record says what's new of one project, and the
 * last value of each wins, in gl-node's order.
 */
export type ProjectStatus = "not-started" | "in-progress" | "completed";
export type Project = {
  /** What the books carry on a line: made from the first name, never changed. */
  identifier: string;
  name: string;
  status: ProjectStatus;
};

export type Metadata = { key: string; value: string };
/** A `ui-dimension-value` record, as gl-node lists it. */
export type ProjectRecord = { description: string; metadata: readonly Metadata[] };

export const PROJECT_STATUSES: readonly { value: ProjectStatus; label: string }[] = [
  { value: "not-started", label: "Not started" },
  { value: "in-progress", label: "In progress" },
  { value: "completed", label: "Completed" }
];
export const NEW_PROJECT_STATUS: ProjectStatus = "in-progress";

/** The most records gl-node gives at once: one request, until a company has more. The forms' own queries ask for as many. */
export const RECORDS_PER_PAGE = 10_000;

export const DIMENSION = "project";
/** The key a line carries its project under, gl-node's convention for a dimension. */
export const PROJECT_KEY = "ui-dim-project";
/** The report by project's filter in its address: one project's id. */
export const PROJECT_PARAMETER = "project";
export const RECORD_KEYS = { dimension: "ui-dimension", name: "ui-label", status: "ui-status", level: "ui-level" } as const;

export function statusLabel(status: ProjectStatus): string {
  return PROJECT_STATUSES.find((candidate) => candidate.value === status)?.label ?? status;
}

function valueOf(metadata: readonly Metadata[], key: string): string | undefined {
  return metadata.find((entry) => entry.key === key)?.value || undefined;
}

/** The projects the records add up to, by name. */
export function projectsFrom(records: readonly ProjectRecord[]): Project[] {
  const projects = new Map<string, Project>();
  for (const { description, metadata } of records) {
    if (valueOf(metadata, RECORD_KEYS.dimension) !== DIMENSION) continue;
    const known = projects.get(description);
    const status = PROJECT_STATUSES.find((candidate) => candidate.value === valueOf(metadata, RECORD_KEYS.status))?.value;
    projects.set(description, {
      identifier: description,
      name: valueOf(metadata, RECORD_KEYS.name) ?? known?.name ?? description,
      status: status ?? known?.status ?? NEW_PROJECT_STATUS
    });
  }
  return [...projects.values()].sort((left, right) => left.name.localeCompare(right.name, "en-US", { numeric: true }) || left.identifier.localeCompare(right.identifier));
}

/** Two names that are one, whatever their capitals. */
export function sameName(left: string, right: string): boolean {
  return left.normalize("NFC").toLowerCase() === right.normalize("NFC").toLowerCase();
}

/**
 * The project a line counts under, as gl-node's report reads it: its own,
 * or without one its entry's (one typed into the `.bean`; the app writes
 * each line's own). An empty value of its own leaves the line out of its
 * entry's. "" for none.
 */
export function lineProject(lineMetadata: readonly Metadata[] | null | undefined, entryMetadata: readonly Metadata[] | null | undefined = null): string {
  const own = (lineMetadata ?? []).find((entry) => entry.key === PROJECT_KEY);
  return own ? own.value : (valueOf(entryMetadata ?? [], PROJECT_KEY) ?? "");
}

/**
 * Whether a line on `account` can be given a project: gl-node's report by
 * project reads income and expense lines only, so one on a bank, asset,
 * liability or equity line would count nowhere (the maintainer, 2026-12-16).
 */
/** Over a greyed *Project* box, on a line that isn't income or an expense. */
export const PROJECT_HINT = "A project goes on an income or expense line.";

export function takesProject(account: string): boolean {
  return account.startsWith("Income:") || account.startsWith("Expenses:");
}

/** A project's name by its id; the id itself for one the list doesn't have. */
export function projectName(projects: readonly Project[], identifier: string): string {
  return projects.find((project) => project.identifier === identifier)?.name ?? identifier;
}

/**
 * The projects a line can be given: those not completed, and whichever
 * the form's lines already carry (`onLines`), completed or unknown, so
 * what's saved still shows.
 */
export function projectChoices(projects: readonly Project[], onLines: readonly string[]): { value: string; label: string }[] {
  const carried = new Set(onLines.filter((identifier) => identifier !== ""));
  const listed = projects.filter((project) => project.status !== "completed" || carried.has(project.identifier));
  const unknown = [...carried].filter((identifier) => !projects.some((project) => project.identifier === identifier)).sort();
  return [...listed.map((project) => ({ value: project.identifier, label: project.name })), ...unknown.map((identifier) => ({ value: identifier, label: identifier }))];
}

/** The project a pasted cell names: one that can be chosen, by its name or its id, whatever the capitals; "" for none. */
export function projectNamedBy(projects: readonly Project[], text: string): string {
  const wanted = text.trim();
  if (wanted === "") return "";
  const open = projects.filter((project) => project.status !== "completed");
  return (open.find((project) => sameName(project.name, wanted)) ?? open.find((project) => sameName(project.identifier, wanted)))?.identifier ?? "";
}

/** The projects a name filter and a status choice leave (`""`: every status). */
export function filterProjects(projects: readonly Project[], search: string, status: ProjectStatus | ""): Project[] {
  const wanted = search.trim().toLowerCase();
  return projects.filter((project) => (status === "" || project.status === status) && project.name.toLowerCase().includes(wanted));
}
