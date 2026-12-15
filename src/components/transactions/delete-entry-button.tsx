"use client";

import { useState } from "react";

import { BankDeleteQuestion } from "@/components/transactions/bank-delete-question";
import { Button } from "@/components/ui/button";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast/toast-context";
import type { AccountNames } from "@/lib/accounts/account-display";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { rereadEverything } from "@/lib/gl-node/rereads";
import { sendLedgerRequests } from "@/lib/gl-node/use-ledger-query";
import { DELETE_QUESTION, deletedMessage, deleteEntry, deleteRefusal, type DeleteRefusal } from "@/lib/transactions/delete-entry";

type EntryDeleteOptions = {
  txid: string;
  names: AccountNames;
  /** Once it's deleted: the window closes; the screens behind it have been asked to read again. */
  onDeleted: () => void;
  /** Why it wasn't deleted, for the window to say (null clears what it said). */
  onRefused: (refusal: DeleteRefusal | null) => void;
};

/**
 * Deleting an entry (docs/parity/editing.md, part 1), for *Delete* and the
 * buttons of a bank's change (part 1b): sends it, says where it went or
 * why it couldn't. `bankNotConnected` once a refusal says only *Exclude
 * it* can work.
 */
export function useEntryDelete({ txid, names, onDeleted, onRefused }: EntryDeleteOptions) {
  const { active } = useCompanies();
  const { toast } = useToast();
  const [deleting, setDeleting] = useState(false);
  const [bankNotConnected, setBankNotConnected] = useState(false);

  async function send(excludeFromInbox: boolean) {
    if (!active) return;
    const company = active;
    setDeleting(true);
    onRefused(null);
    try {
      const deletion = await deleteEntry((operation, variables) => sendLedgerRequests(company, [{ operation, variables }], new AbortController().signal).then(([result]) => result), txid, excludeFromInbox);
      if (deletion.ok) {
        toast({ variant: "success", title: deletedMessage(deletion.bankOutcome) });
        rereadEverything();
        onDeleted();
        return;
      }
      const refusal = deleteRefusal(deletion, names);
      if (refusal.bankNotConnected) setBankNotConnected(true);
      // Someone deleted it meanwhile: the window and the screens behind it show that at once.
      if (refusal.deleted) rereadEverything();
      onRefused(refusal);
    } catch (error) {
      onRefused({ text: connectionErrorMessage(error, company.nodeUrl), showLatest: false, deleted: false, bankNotConnected: false });
    } finally {
      setDeleting(false);
    }
  }

  /** The usual question first, then the delete. */
  async function askAndSend() {
    if (await requestConfirmation({ ...DELETE_QUESTION, confirmLabel: "Delete" })) await send(false);
  }

  return { deleting, bankNotConnected, send, askAndSend };
}

type DeleteQuestionOptions = EntryDeleteOptions & {
  /** From the bank feed, and still at the bank: the question asks where its bank transaction goes. */
  fromBank: boolean;
};

/** Asking before a delete, for a button or a menu's item: `start` asks, `question` is the bank's question while it's open. */
export function useDeleteQuestion({ fromBank, ...options }: DeleteQuestionOptions) {
  const { deleting, bankNotConnected, send, askAndSend } = useEntryDelete(options);
  const [asking, setAsking] = useState(false);
  const question = asking ? (
    <BankDeleteQuestion
      question={DELETE_QUESTION}
      bankNotConnected={bankNotConnected}
      onAnswer={(choice) => {
        setAsking(false);
        if (choice !== null) void send(choice === "exclude");
      }}
    />
  ) : null;
  return { deleting, start: () => (fromBank ? setAsking(true) : void askAndSend()), question };
}

/** *Delete* (docs/parity/editing.md, part 1): asks, deletes, says where it went or why it couldn't. */
export function DeleteEntryButton(options: DeleteQuestionOptions) {
  const { deleting, start, question } = useDeleteQuestion(options);
  return (
    <>
      <Button variant="secondary" onClick={start} disabled={deleting}>
        {deleting ? "Deleting…" : "Delete"}
      </Button>
      {question}
    </>
  );
}
