import { ProjectsDocument, type ProjectsQuery } from "@/graphql/generated/ledger/projects";
import type { LedgerLoad, LedgerSend } from "@/lib/gl-node/use-ledger-load";
import { projectsFrom, type Project, type ProjectRecord } from "@/lib/projects/projects";

/** The most records gl-node gives at once: one request, until a company has more. The forms' own queries ask for as many. */
export const RECORDS_PER_PAGE = 10_000;

/** The project records from `offset` on, page by page: a change can be anywhere among them. */
async function recordsFrom(send: LedgerSend, offset: number): Promise<ProjectRecord[]> {
  const records: ProjectRecord[] = [];
  for (;;) {
    const [answer] = (await send([{ operation: ProjectsDocument.toString(), variables: { limit: RECORDS_PER_PAGE, offset: offset + records.length } }])) as [ProjectsQuery];
    records.push(...answer.records);
    if (answer.records.length < RECORDS_PER_PAGE) return records;
  }
}

/** Every project of the company. */
export const loadProjects: LedgerLoad<Project[]> = async (send) => projectsFrom(await recordsFrom(send, 0));

/** The records after a first page that came back full; asked with `null`, it asks nothing. */
export const loadLaterProjectRecords: LedgerLoad<ProjectRecord[] | null> = async (send, asked) => {
  const offset = JSON.parse(asked) as number | null;
  return offset === null ? null : recordsFrom(send, offset);
};
