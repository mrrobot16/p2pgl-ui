"use client";

import { useEntryDelete } from "@/components/transactions/delete-entry-button";
import { Button } from "@/components/ui/button";
import type { AccountNames } from "@/lib/accounts/account-display";
import type { Amount } from "@/lib/money/amounts";
import type { DeleteRefusal } from "@/lib/transactions/delete-entry";
import { bankChangeNote, type BankChange } from "@/lib/transactions/bank-change";

type BankChangeNoteProperties = {
  change: BankChange;
  /** The current version's txid: the one a button deletes. */
  txid: string;
  /** What was posted: the entry's date and its bank line's amount. */
  posted: { date: string; amount: Amount | null };
  /** A key that may delete gets the note's button; any other, the note alone. */
  canDelete: boolean;
  names: AccountNames;
  onDeleted: () => void;
  onRefused: (refusal: DeleteRefusal | null) => void;
};

/**
 * What the bank did to a posted transaction, in its window
 * (docs/parity/editing.md, part 1b). Changed: *Use the bank's version*
 * deletes it back to Pending at once, to be posted again as the bank has it
 * now. Withdrawn: *Delete it* asks the usual question first.
 */
export function BankChangeNote({ change, txid, posted, canDelete, names, onDeleted, onRefused }: BankChangeNoteProperties) {
  const { deleting, send, askAndSend } = useEntryDelete({ txid, names, onDeleted, onRefused });
  const removed = change.kind === "REMOVED";
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-md bg-[var(--color-warning-bg)] px-3 py-2 text-sm text-[var(--color-warning-text)]">
      <p className="min-w-0 flex-1">{bankChangeNote(change, posted)}</p>
      {canDelete ? (
        <Button variant="secondary" size="sm" disabled={deleting} onClick={() => void (removed ? askAndSend() : send(false))}>
          {deleting ? "Deleting…" : removed ? "Delete it" : "Use the bank's version"}
        </Button>
      ) : null}
    </div>
  );
}
