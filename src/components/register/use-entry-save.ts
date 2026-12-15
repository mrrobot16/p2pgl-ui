"use client";

import { useRef } from "react";

import { useOpenEarlier } from "@/components/banking/use-open-earlier";
import { EditTransactionDocument } from "@/graphql/generated/ledger/edit-entry";
import { AppendJournalEntryDocument, type AppendJournalEntryMutation, type TransactionInput } from "@/graphql/generated/ledger/journal-entry";
import { accountNames } from "@/lib/accounts/account-display";
import { openEarlierQuestion } from "@/lib/banking/open-earlier";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { useAllows } from "@/lib/companies/use-key-holder";
import { sendLedgerRequests } from "@/lib/gl-node/use-ledger-query";
import { lateEntryAccounts, type EntryAccount } from "@/lib/register/entry-row";
import { attemptFor, withEntryId, type EntryAttempt } from "@/lib/transactions/entry-metadata";
import { saveRefusal } from "@/lib/transactions/save-refusal";

/**
 * What became of a save; `error` null when the person cancelled opening an
 * account earlier (nothing to say). An edit refused because someone
 * changed the entry meanwhile names its current version (`latestTxid`).
 */
export type SaveOutcome = { saved: true; alreadyExisted: boolean } | { saved: false; error: string | null; latestTxid: string | null };

/** Saving an edit (docs/parity/editing.md, part 3): which entry, and the entry as `editTransaction` takes it, with what the row kept. */
export type EntryEdit = { txid: string; prepare: (input: TransactionInput) => TransactionInput };

/**
 * Writes the register's entry (docs/parity/register.md, *Entering
 * transactions*), or an edit of one: accounts that open after its date are
 * opened earlier first, one dialog for them all. Saved again unchanged
 * after no answer, a new one keeps its `ui-id` and an edit is the same
 * edit, so the books get it once.
 */
export function useEntrySave(accounts: readonly EntryAccount[], ownAccount: string, onAccountsChanged: () => void) {
  const { active } = useCompanies();
  const canOpenEarlier = useAllows()("openAccountEarlier");
  const openEarlier = useOpenEarlier(onAccountsChanged);
  const lastAttempt = useRef<EntryAttempt | null>(null);

  return async function saveEntry(input: TransactionInput, edit: EntryEdit | null = null): Promise<SaveOutcome> {
    if (!active) return { saved: false, error: null, latestTxid: null };
    const late = lateEntryAccounts(input, accounts, ownAccount);
    if (late.length > 0) {
      if (!canOpenEarlier) return { saved: false, error: openEarlierQuestion(late, input.date, input.date).message, latestTxid: null };
      if (!(await openEarlier(late, input.date, input.date))) return { saved: false, error: null, latestTxid: null };
    }
    if (edit !== null) {
      try {
        await sendLedgerRequests(active, [{ operation: EditTransactionDocument.toString(), variables: { txid: edit.txid, input: edit.prepare(input) } }], new AbortController().signal);
        return { saved: true, alreadyExisted: false };
      } catch (error) {
        const refusal = saveRefusal(error, accountNames(accounts), active.nodeUrl);
        return { saved: false, error: refusal.text, latestTxid: refusal.latestTxid };
      }
    }
    lastAttempt.current = attemptFor(input, lastAttempt.current, () => crypto.randomUUID());
    try {
      const operation = AppendJournalEntryDocument.toString();
      const [answer] = (await sendLedgerRequests(active, [{ operation, variables: { input: withEntryId(input, lastAttempt.current.id) } }], new AbortController().signal)) as [AppendJournalEntryMutation];
      lastAttempt.current = null;
      return { saved: true, alreadyExisted: answer.appendTransaction.alreadyExisted };
    } catch (error) {
      return { saved: false, error: connectionErrorMessage(error, active.nodeUrl), latestTxid: null };
    }
  };
}
