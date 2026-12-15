"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast/toast-context";
import type { LedgerAsk } from "@/lib/accounts/account-changes";
import type { AccountNames } from "@/lib/accounts/account-display";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { rereadEverything } from "@/lib/gl-node/rereads";
import { sendLedgerRequests } from "@/lib/gl-node/use-ledger-query";
import { deleteSeveral, severalResult, type SeveralKind, type SeveralResult, type TickedEntry } from "@/lib/transactions/delete-several";

/** With some of several refused: how many went, then each one that didn't and why. */
function RefusedWindow({ result, labels, onClose }: { result: SeveralResult; labels: ReadonlyMap<string, string>; onClose: () => void }) {
  return (
    <Modal open onClose={onClose} title={result.title} description={result.description} size="md" onTop>
      <ul className="mb-6 flex flex-col text-sm">
        {result.refusals.map((refusal) => (
          <li key={refusal.txid} className="border-t border-[var(--color-table-divider)] py-2.5">
            <span className="block font-medium text-[var(--color-text-global)]">{labels.get(refusal.txid)}</span>
            <span className="block text-[var(--color-negative)]">{refusal.text}</span>
          </li>
        ))}
      </ul>
      <div className="flex justify-end">
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  );
}

type DeleteSeveralOptions = {
  kind: SeveralKind;
  names: AccountNames;
  /** Those that left the books: the list unticks them; every screen has been asked to read again. */
  onDeleted: (txids: string[]) => void;
};

/**
 * Deleting several entries, or *Undo* on *Posted* (docs/parity/editing.md,
 * part 4): sends them, then says what happened in a toast, or, with some
 * of several refused, in a window naming each (`refused`, to render).
 */
export function useDeleteSeveral({ kind, names, onDeleted }: DeleteSeveralOptions) {
  const { active } = useCompanies();
  const { toast } = useToast();
  const [sending, setSending] = useState(false);
  const [refused, setRefused] = useState<{ result: SeveralResult; labels: ReadonlyMap<string, string> } | null>(null);
  // Refused because their bank isn't connected: only *Exclude it* can work for these.
  const [notConnected, setNotConnected] = useState<ReadonlySet<string>>(new Set());

  const ask: LedgerAsk = async (operation, variables) => {
    if (!active) throw new Error("No company is open.");
    const [result] = await sendLedgerRequests(active, [{ operation, variables }], new AbortController().signal);
    return result;
  };
  const sayError = (error: unknown) => toast({ variant: "error", title: connectionErrorMessage(error, active?.nodeUrl ?? "") });

  /** Deletes them; `excluded` are those whose bank transaction is excluded instead of going back to Pending. */
  async function send(entries: readonly TickedEntry[], excluded: ReadonlySet<string> = new Set()) {
    setSending(true);
    const { deletions, error } = await deleteSeveral(
      ask,
      entries.map(({ txid }) => ({ txid, excludeFromInbox: excluded.has(txid) }))
    );
    setSending(false);
    if (error !== null) sayError(error);
    if (deletions.length === 0) return;

    const result = severalResult(kind, deletions, names);
    const deleted = deletions.filter((deletion) => deletion.ok).map((deletion) => deletion.txid);
    if (deleted.length > 0) onDeleted(deleted);
    // One that someone changed or deleted meanwhile: the list behind shows that too.
    if (deleted.length > 0 || deletions.some((deletion) => deletion.code === "NOT_CURRENT")) rereadEverything();
    setNotConnected(new Set([...notConnected, ...result.refusals.filter((refusal) => refusal.bankNotConnected).map((refusal) => refusal.txid)]));

    if (result.refusals.length === 0) toast({ variant: "success", title: result.title, description: result.description });
    else if (deletions.length === 1) toast({ variant: "error", title: result.refusals[0].text });
    else setRefused({ result, labels: new Map(entries.map((entry) => [entry.txid, entry.label])) });
  }

  return { ask, sayError, sending, notConnected, send, refused: refused ? <RefusedWindow {...refused} onClose={() => setRefused(null)} /> : null };
}
