"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { Modal } from "@/components/ui/modal";
import { RadioGroup } from "@/components/ui/radio-group";
import { useToast } from "@/components/ui/toast/toast-context";
import type { AccountNames } from "@/lib/accounts/account-display";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { rereadEverything } from "@/lib/gl-node/rereads";
import { sendLedgerRequests } from "@/lib/gl-node/use-ledger-query";
import { BANK_NOT_CONNECTED, DELETE_QUESTION, deletedMessage, deleteEntry, deleteRefusal, type DeleteRefusal } from "@/lib/transactions/delete-entry";

type BankChoice = "pending" | "exclude";

const BANK_CHOICES = [
  { value: "pending", label: "Back to Pending" },
  { value: "exclude", label: "Exclude it" }
];

/**
 * The question for an entry from the bank (docs/parity/editing.md,
 * *Deleting one from the bank*): where its bank transaction goes, *Back to
 * Pending* chosen at first; only *Exclude it* once its bank is known not
 * to be connected.
 */
function BankDeleteQuestion({ bankNotConnected, onAnswer }: { bankNotConnected: boolean; onAnswer: (choice: BankChoice | null) => void }) {
  const [choice, setChoice] = useState<BankChoice>(bankNotConnected ? "exclude" : "pending");
  return (
    <Modal open onClose={() => onAnswer(null)} title={DELETE_QUESTION.title} size="sm" onTop>
      <p className="mb-4 text-sm text-[var(--color-text-primary)]">{DELETE_QUESTION.message}</p>
      <div className="mb-6">
        <RadioGroup label="In Bank Transactions:" value={choice} onChange={(value) => setChoice(value as BankChoice)} options={bankNotConnected ? BANK_CHOICES.filter((each) => each.value === "exclude") : BANK_CHOICES} />
        {bankNotConnected ? <p className="mt-2 text-xs text-[var(--color-icon-secondary)]">{BANK_NOT_CONNECTED}</p> : null}
      </div>
      <div className="flex justify-end gap-3">
        <Button variant="secondary" onClick={() => onAnswer(null)}>
          Cancel
        </Button>
        <Button variant="secondary" onClick={() => onAnswer(choice)}>
          Delete
        </Button>
      </div>
    </Modal>
  );
}

type DeleteEntryButtonProperties = {
  txid: string;
  fromBank: boolean;
  names: AccountNames;
  /** Once it's deleted: the window closes; the screens behind it have been asked to read again. */
  onDeleted: () => void;
  /** Why it wasn't deleted, for the window to say (null clears what it said). */
  onRefused: (refusal: DeleteRefusal | null) => void;
};

/** *Delete* (docs/parity/editing.md, part 1): asks, deletes, says where it went or why it couldn't. */
export function DeleteEntryButton({ txid, fromBank, names, onDeleted, onRefused }: DeleteEntryButtonProperties) {
  const { active } = useCompanies();
  const { toast } = useToast();
  const [asking, setAsking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // Learnt from a refusal: only *Exclude it* can work for this entry.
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

  async function start() {
    if (fromBank) {
      setAsking(true);
      return;
    }
    if (await requestConfirmation({ ...DELETE_QUESTION, confirmLabel: "Delete" })) await send(false);
  }

  return (
    <>
      <Button variant="secondary" onClick={() => void start()} disabled={deleting}>
        {deleting ? "Deleting…" : "Delete"}
      </Button>
      {asking ? (
        <BankDeleteQuestion
          bankNotConnected={bankNotConnected}
          onAnswer={(choice) => {
            setAsking(false);
            if (choice !== null) void send(choice === "exclude");
          }}
        />
      ) : null}
    </>
  );
}
