import { ProjectsDocument, type ProjectsQuery } from "@/graphql/generated/ledger/projects";
import type { LedgerLoad, LedgerSend } from "@/lib/gl-node/use-ledger-load";
import { RECORDS_PER_PAGE, projectsFrom, type Project, type ProjectRecord } from "@/lib/projects/projects";

/** The project records from `offset` on, page by page: a change can be anywhere among them. */
export async function recordsFrom(send: LedgerSend, offset: number): Promise<ProjectRecord[]> {
  const records: ProjectRecord[] = [];
  for (;;) {
    const [answer] = (await send([{ operation: ProjectsDocument.toString(), variables: { limit: RECORDS_PER_PAGE, offset: offset + records.length } }])) as [ProjectsQuery];
    records.push(...answer.records);
    if (answer.records.length < RECORDS_PER_PAGE) return records;
  }
}

/** Every project of the company. */
export const loadProjects: LedgerLoad<Project[]> = async (send) => projectsFrom(await recordsFrom(send, 0));
