"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { BankChangeNote } from "@/components/transactions/bank-change-note";
import { DeleteEntryButton } from "@/components/transactions/delete-entry-button";
import { EntryDetails, ReverseButton } from "@/components/transactions/entry-details";
import { HistoryList, VersionView } from "@/components/transactions/entry-history-list";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { RetryButton } from "@/components/ui/retry-button";
import { EntryHistoryDocument } from "@/graphql/generated/ledger/entry-history";
import type { AccountNames } from "@/lib/accounts/account-display";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useAllows } from "@/lib/companies/use-key-holder";
import { rereadEverything } from "@/lib/gl-node/rereads";
import { useLedgerQuery } from "@/lib/gl-node/use-ledger-query";
import { useProjectList } from "@/lib/projects/use-project-list";
import { bankLineAmount } from "@/lib/transactions/bank-change";
import type { DeleteRefusal } from "@/lib/transactions/delete-entry";
import { changeText, entryState, historyLines, isFromBank, type HistoryLine } from "@/lib/transactions/entry-history";
import { isTxid, NOT_IN_BOOKS, type TransactionEntry } from "@/lib/transactions/transaction-rows";

/** Why a delete was refused, where it happened; with *Show the latest* when someone changed the entry meanwhile. */
function RefusalNote({ refusal, onShowLatest }: { refusal: DeleteRefusal; onShowLatest: () => void }) {
  return (
    <div role="alert" className="mt-4 flex flex-wrap items-center gap-3 text-sm text-[var(--color-negative)]">
      <span>{refusal.text}</span>
      {refusal.showLatest ? (
        <Button variant="secondary" size="sm" onClick={onShowLatest}>
          Show the latest
        </Button>
      ) : null}
    </div>
  );
}

type EntryWindowProperties = {
  txid: string;
  preview: TransactionEntry | null;
  names: AccountNames;
  nodeUrl: string;
  onClose: () => void;
  /** No *Edit*, *Delete* or *Reverse*: opened from the form, for its history. */
  readOnly: boolean;
};

/**
 * The entry an address names, from gl-node 0.10.0's history of it (docs/parity/editing.md,
 * part 1): as it is now (an old version's txid opens it), or as it was when
 * deleted; *Delete* for a key that may; what the bank did to it since it
 * was posted (part 1b); and its history, each line opening that version. The list's own copy shows while the history loads.
 */
function EntryWindow({ txid, preview, names, nodeUrl, onClose, readOnly }: EntryWindowProperties) {
  const router = useRouter();
  const allows = useAllows();
  const answer = useLedgerQuery(EntryHistoryDocument, { txid });
  // The projects its lines name, asked with its history.
  const projects = useProjectList(answer.data?.records ?? null);
  const [viewing, setViewing] = useState<HistoryLine | null>(null);
  const [refusal, setRefusal] = useState<DeleteRefusal | null>(null);

  if (answer.error !== null) {
    return (
      <span role="alert" className="flex flex-col items-start gap-3 text-sm text-[var(--color-negative)]">
        {connectionErrorMessage(answer.error, nodeUrl)}
        <RetryButton error={answer.error} onRetry={answer.retry} />
      </span>
    );
  }
  if (answer.data === null) return preview ? <EntryDetails entry={preview} names={names} /> : <p role="status">Loading…</p>;
  const history = answer.data.entryHistory;
  const state = history ? entryState(history) : null;
  if (history === null || state === null) return <p className="text-sm text-[var(--color-text-primary)]">{NOT_IN_BOOKS}</p>;
  if (viewing !== null) return <VersionView line={viewing} versions={history.versions} names={names} projects={projects} nodeUrl={nodeUrl} onBack={() => setViewing(null)} />;

  const { entry, deletion } = state;
  const inBooks = deletion === null && entry.current;
  const canDelete = inBooks && !readOnly && allows("deleteTransactions");
  // Part 2: the Journal Entry form, filled in; closing it comes back here.
  const canEdit = inBooks && !readOnly && allows("editTransaction");
  const footer =
    inBooks && !readOnly ? (
      <div className="mt-5 flex items-center gap-3">
        {canEdit ? (
          <Button variant="secondary" onClick={() => router.push(`/app/journal?edit=${entry.txid}`)}>
            Edit
          </Button>
        ) : null}
        {/* A withdrawn one can't go back to Pending: the usual question, with no choice. */}
        {canDelete ? <DeleteEntryButton key={entry.txid} txid={entry.txid} fromBank={isFromBank(entry) && entry.bankChange?.kind !== "REMOVED"} names={names} onDeleted={onClose} onRefused={setRefusal} /> : null}
        <span className="ml-auto">
          <ReverseButton entry={entry} />
        </span>
      </div>
    ) : null;
  return (
    <>
      {deletion !== null ? (
        <p className="mb-4 rounded-md bg-[var(--color-container-background-accent)] px-3 py-2 text-sm text-[var(--color-text-global)]">{changeText(deletion)}</p>
      ) : null}
      {inBooks && entry.bankChange ? (
        <BankChangeNote
          key={entry.txid}
          change={entry.bankChange}
          txid={entry.txid}
          posted={{ date: entry.date, amount: bankLineAmount(entry.postings) }}
          canDelete={canDelete}
          names={names}
          onDeleted={onClose}
          onRefused={setRefusal}
        />
      ) : null}
      <EntryDetails entry={entry} names={names} projects={projects} footer={footer} />
      {refusal !== null ? (
        <RefusalNote
          refusal={refusal}
          onShowLatest={() => {
            setRefusal(null);
            rereadEverything();
          }}
        />
      ) : null}
      <HistoryList lines={historyLines(history)} onOpen={setViewing} />
    </>
  );
}

type TransactionDialogProperties = {
  txid: string;
  /** The entry when the list shown holds it: shown at once, while its history loads. */
  entry: TransactionEntry | null;
  /** The names the accounts show, as typed. */
  names: AccountNames;
  nodeUrl: string;
  onClose: () => void;
  /** Over the Journal Entry form, for its *History*: above it, with nothing to change from here. */
  fromForm?: boolean;
};

/** The window an entry opens in, from a list or from its address. */
export function TransactionDialog({ txid, entry, names, nodeUrl, onClose, fromForm = false }: TransactionDialogProperties) {
  return (
    <Modal open onClose={onClose} title="Transaction" size="lg" onTop={fromForm}>
      {isTxid(txid) ? (
        <EntryWindow txid={txid} preview={entry} names={names} nodeUrl={nodeUrl} onClose={onClose} readOnly={fromForm} />
      ) : (
        // One not of 64 hex characters names no entry, and gl-node isn't asked.
        <p className="text-sm text-[var(--color-text-primary)]">{NOT_IN_BOOKS}</p>
      )}
    </Modal>
  );
}
