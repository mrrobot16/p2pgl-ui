"use client";

import { useMemo } from "react";

import { useLedgerLoad } from "@/lib/gl-node/use-ledger-load";
import { loadLaterProjectRecords, RECORDS_PER_PAGE } from "@/lib/projects/load-projects";
import { projectsFrom, type Project, type ProjectRecord } from "@/lib/projects/projects";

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
