"use client";

import { useAllows } from "@/lib/companies/use-key-holder";

/**
 * The register's columns: its seven, after one of checkboxes for a key
 * that may delete (docs/parity/editing.md, part 4). The open row asks here
 * too, since it spans them.
 */
export function useRegisterColumns(): { canDelete: boolean; first: number; columnCount: number } {
  const canDelete = useAllows()("deleteTransactions");
  const first = canDelete ? 1 : 0;
  return { canDelete, first, columnCount: first + 7 };
}
