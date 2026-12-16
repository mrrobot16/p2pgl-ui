"use client";

import { useMemo } from "react";

import { useLedgerLoad, type LedgerLoad } from "@/lib/gl-node/use-ledger-load";
import { RECORDS_PER_PAGE, projectsFrom, type Project, type ProjectRecord } from "@/lib/projects/projects";

/**
 * The records after a first page that came back full; asked with `null`,
 * it asks nothing. The code that pages through them is loaded only then: a
 * company rarely has 10,000 records, and the screens stay within their
 * first-load budget.
 */
const loadLaterProjectRecords: LedgerLoad<ProjectRecord[] | null> = async (send, asked) => {
  const offset = JSON.parse(asked) as number | null;
  if (offset === null) return null;
  const { recordsFrom } = await import("@/lib/projects/load-projects");
  return recordsFrom(send, offset);
};

/**
 * The company's projects, from the project records a screen asked for with
 * its own request (`firstPage`; null until it's in). A first page that
 * came back full is followed by the rest, asked apart; until they're in,
 * and if they fail, the projects are the first page's.
 */
export function useProjectList(firstPage: readonly ProjectRecord[] | null): Project[] | null {
  const full = firstPage !== null && firstPage.length >= RECORDS_PER_PAGE;
  const later = useLedgerLoad(loadLaterProjectRecords, JSON.stringify(full ? RECORDS_PER_PAGE : null)).data;
  return useMemo(() => (firstPage === null ? null : projectsFrom(later ? [...firstPage, ...later] : firstPage)), [firstPage, later]);
}
