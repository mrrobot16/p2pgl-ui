import { DIMENSION, RECORD_KEYS, sameName, type Metadata, type Project, type ProjectStatus } from "@/lib/projects/projects";

// What adding or changing a project writes (docs/parity/projects.md), apart
// from projects.ts so only the panel, opened on a click, loads it.

const NAME_MAXIMUM_LENGTH = 100;
const IDENTIFIER_MAXIMUM_LENGTH = 60;

/** What the dimension is, written with the company's first project: `ui-level` says each line has its own. */
export const PROJECT_DEFINITION: Metadata[] = [
  { key: RECORD_KEYS.name, value: "Project" },
  { key: RECORD_KEYS.level, value: "line" }
];

/** The id a new project's name gives: its letters and numbers, in any script, joined by `-`, and numbered when it's taken. */
export function projectIdentifier(name: string, projects: readonly Project[]): string {
  const words = name.normalize("NFC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const base = [...words.join("-")].slice(0, IDENTIFIER_MAXIMUM_LENGTH).join("").replace(/-$/, "") || DIMENSION;
  const taken = new Set(projects.map((project) => project.identifier));
  let identifier = base;
  for (let number = 2; taken.has(identifier); number += 1) identifier = `${base}-${number}`;
  return identifier;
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
