"use client";

import { allows, type KeyHolder } from "@/lib/companies/key-holder";
import { useCompanies } from "@/lib/companies/use-companies";
import { shownNavigation, type ShownNavigation } from "@/lib/navigation/allowed-pages";

/** Who the open company's key is; null until `me` has answered. */
export function useKeyHolder(): KeyHolder | null {
  return useCompanies().active?.keyHolder ?? null;
}

/** Whether the open company's key may run a root field (nothing, until `me` has answered). */
export function useAllows(): (field: string) => boolean {
  const keyHolder = useKeyHolder();
  return (field) => allows(keyHolder, field);
}

/**
 * The navigation the open company's key sees. While `me` is asked, only
 * pages every key may open; with no company open (the UI kit), every page.
 */
export function useShownNavigation(): ShownNavigation {
  const { ready, active } = useCompanies();
  const allowedFields = ready && active ? (active.keyHolder?.allowedFields ?? []) : ready ? null : [];
  return shownNavigation(allowedFields);
}
