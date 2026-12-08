"use client";

import { useRef } from "react";

import { useOpenEarlier } from "@/components/banking/use-open-earlier";
import { AppendJournalEntryDocument, type AppendJournalEntryMutation, type TransactionInput } from "@/graphql/generated/ledger/journal-entry";
import { openEarlierQuestion } from "@/lib/banking/open-earlier";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { useAllows } from "@/lib/companies/use-key-holder";
import { sendLedgerRequests } from "@/lib/gl-node/use-ledger-query";
import { lateEntryAccounts, type EntryAccount } from "@/lib/register/entry-row";
import { attemptFor, withEntryId, type EntryAttempt } from "@/lib/transactions/entry-metadata";

/** What became of a save; `error` null when the person cancelled opening an account earlier (nothing to say). */
export type SaveOutcome = { saved: true; alreadyExisted: boolean } | { saved: false; error: string | null };

/**
 * Writes the register's entry (docs/parity/register.md, *Entering
 * transactions*): accounts that open after its date are opened earlier
 * first, one dialog for them all. Saved again unchanged after no answer, it
 * keeps its `ui-id`, so the books get it once.
 */
export function useEntrySave(accounts: readonly EntryAccount[], ownAccount: string, onAccountsChanged: () => void) {
  const { active } = useCompanies();
  const canOpenEarlier = useAllows()("openAccountEarlier");
  const openEarlier = useOpenEarlier(onAccountsChanged);
  const lastAttempt = useRef<EntryAttempt | null>(null);

  return async function saveEntry(input: TransactionInput): Promise<SaveOutcome> {
    if (!active) return { saved: false, error: null };
    const late = lateEntryAccounts(input, accounts, ownAccount);
    if (late.length > 0) {
      if (!canOpenEarlier) return { saved: false, error: openEarlierQuestion(late, input.date, input.date).message };
      if (!(await openEarlier(late, input.date, input.date))) return { saved: false, error: null };
    }
    lastAttempt.current = attemptFor(input, lastAttempt.current, () => crypto.randomUUID());
    try {
      const operation = AppendJournalEntryDocument.toString();
      const [answer] = (await sendLedgerRequests(active, [{ operation, variables: { input: withEntryId(input, lastAttempt.current.id) } }], new AbortController().signal)) as [AppendJournalEntryMutation];
      lastAttempt.current = null;
      return { saved: true, alreadyExisted: answer.appendTransaction.alreadyExisted };
    } catch (error) {
      return { saved: false, error: connectionErrorMessage(error, active.nodeUrl) };
    }
  };
}
