import { ProjectsDocument, type ProjectsQuery } from "@/graphql/generated/ledger/projects";
import type { LedgerLoad } from "@/lib/gl-node/use-ledger-load";
import { projectsFrom, type Project, type ProjectRecord } from "@/lib/projects/projects";

/** The most records gl-node gives at once: one request, until a company has more. */
const RECORDS_PER_PAGE = 10_000;

/** Every project of the company, from all its records: a change can be anywhere among them. */
export const loadProjects: LedgerLoad<Project[]> = async (send) => {
  const records: ProjectRecord[] = [];
  for (;;) {
    const [answer] = (await send([{ operation: ProjectsDocument.toString(), variables: { limit: RECORDS_PER_PAGE, offset: records.length } }])) as [ProjectsQuery];
    records.push(...answer.records);
    if (answer.records.length < RECORDS_PER_PAGE) return projectsFrom(records);
  }
};
