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

type Metadata = { key: string; value: string };
/** A `ui-dimension-value` record, as gl-node lists it. */
export type ProjectRecord = { description: string; metadata: readonly Metadata[] };

export const PROJECT_STATUSES: readonly { value: ProjectStatus; label: string }[] = [
  { value: "not-started", label: "Not started" },
  { value: "in-progress", label: "In progress" },
  { value: "completed", label: "Completed" }
];
export const NEW_PROJECT_STATUS: ProjectStatus = "in-progress";

const DIMENSION = "project";
const RECORD_KEYS = { dimension: "ui-dimension", name: "ui-label", status: "ui-status", level: "ui-level" } as const;
const NAME_MAXIMUM_LENGTH = 100;
const IDENTIFIER_MAXIMUM_LENGTH = 60;

/** What the dimension is, written with the company's first project: `ui-level` says each line has its own. */
export const PROJECT_DEFINITION: Metadata[] = [
  { key: RECORD_KEYS.name, value: "Project" },
  { key: RECORD_KEYS.level, value: "line" }
];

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

/** The id a new project's name gives: its letters and numbers, in any script, joined by `-`, and numbered when it's taken. */
export function projectIdentifier(name: string, projects: readonly Project[]): string {
  const words = name.normalize("NFC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const base = [...words.join("-")].slice(0, IDENTIFIER_MAXIMUM_LENGTH).join("").replace(/-$/, "") || DIMENSION;
  const taken = new Set(projects.map((project) => project.identifier));
  let identifier = base;
  for (let number = 2; taken.has(identifier); number += 1) identifier = `${base}-${number}`;
  return identifier;
}

function sameName(left: string, right: string): boolean {
  return left.normalize("NFC").toLowerCase() === right.normalize("NFC").toLowerCase();
}

/** Why a name can't be saved, or null; `own` is the project being renamed. */
export function projectNameProblem(typed: string, projects: readonly Project[], own: Project | null): string | null {
  const name = typed.trim();
  if (name === "") return "Enter a name.";
  if ([...name].length > NAME_MAXIMUM_LENGTH) return `Use at most ${NAME_MAXIMUM_LENGTH} characters.`;
  if (projects.some((project) => project.identifier !== own?.identifier && sameName(project.name, name))) return "There's already a project with that name.";
  return null;
}

/** The record for a new project (`before` null) or for what changed of one; null when nothing did. */
export function projectMetadata(before: Project | null, after: { name: string; status: ProjectStatus }): Metadata[] | null {
  const name = after.name.trim();
  const changes: Metadata[] = [];
  if (name !== before?.name) changes.push({ key: RECORD_KEYS.name, value: name });
  if (after.status !== before?.status) changes.push({ key: RECORD_KEYS.status, value: after.status });
  return changes.length === 0 ? null : [{ key: RECORD_KEYS.dimension, value: DIMENSION }, ...changes];
}

/** The projects a name filter and a status choice leave (`""`: every status). */
export function filterProjects(projects: readonly Project[], search: string, status: ProjectStatus | ""): Project[] {
  const wanted = search.trim().toLowerCase();
  return projects.filter((project) => (status === "" || project.status === status) && project.name.toLowerCase().includes(wanted));
}
