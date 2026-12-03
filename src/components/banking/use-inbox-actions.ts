"use client";

import { useState } from "react";

import { useToast } from "@/components/ui/toast/toast-context";
import { ClassifyBankTransactionsDocument, FetchBankTransactionsDocument, IgnoreBankTransactionsDocument, type ClassifyBankTransactionsMutation, type FetchBankTransactionsMutation, type IgnoreBankTransactionsMutation } from "@/graphql/generated/ledger/banking";
import type { ConnectedBank } from "@/lib/banking/banks";
import { transactionsWord, type InboxDraft, type InboxEntry } from "@/lib/banking/inbox";
import { bookingRefusal, type InboxCategory } from "@/lib/banking/inbox-categories";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { GlNodeError } from "@/lib/gl-node/client";
import { sendLedgerRequests } from "@/lib/gl-node/use-ledger-query";

/** gl-node books, excludes or restores up to this many in one call. */
export const PER_CALL = 200;

/** What a key that isn't an admin's is told when it presses *Update* (fetching is an admin's). */
export const UPDATE_NEEDS_ADMIN = "Update needs an admin key.";

const DRAFTS_KEY = "newgl:bank-inbox-drafts";
const EMPTY_DRAFT: InboxDraft = { account: "", memo: "" };

/**
 * The category and memo chosen for each waiting transaction, kept for the
 * browser session until it's posted (docs/parity/bank-transactions.md), per
 * company.
 */
export function useInboxDrafts(company: string) {
  const storageKey = `${DRAFTS_KEY}:${company}`;
  // The company gate renders this only in the browser, so storage can be read here.
  const [drafts, setDrafts] = useState<Record<string, InboxDraft>>(() => {
    try {
      return JSON.parse(window.sessionStorage.getItem(storageKey) ?? "{}") as Record<string, InboxDraft>;
    } catch {
      return {};
    }
  });

  function store(next: Record<string, InboxDraft>) {
    setDrafts(next);
    try {
      window.sessionStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Without storage the choices last as long as the page.
    }
  }

  return {
    drafts,
    update: (transactionId: string, patch: Partial<InboxDraft>) => store({ ...drafts, [transactionId]: { ...EMPTY_DRAFT, ...drafts[transactionId], ...patch } }),
    forget: (transactionIds: readonly string[]) => store(Object.fromEntries(Object.entries(drafts).filter(([transactionId]) => !transactionIds.includes(transactionId))))
  };
}

/**
 * Posting, excluding and *Update* (docs/parity/bank-transactions.md), each
 * said in a toast. `onChanged` reloads the screen after something went
 * through; `onDone` hears which transactions left the inbox. *Undo* on
 * Excluded is `useRestoreAction`, in the inbox's own code.
 */
export function useInboxActions(onChanged: () => void, onDone: (transactionIds: string[]) => void) {
  const { active } = useCompanies();
  const { toast } = useToast();

  async function ask<Result>(operation: string, variables: Record<string, unknown>): Promise<Result> {
    if (!active) throw new Error("No company is open.");
    const [answer] = await sendLedgerRequests(active, [{ operation, variables }], new AbortController().signal);
    return answer as Result;
  }

  function failed(error: unknown, forbidden?: string) {
    const message = forbidden && error instanceof GlNodeError && error.kind === "forbidden" ? forbidden : connectionErrorMessage(error, active?.nodeUrl ?? "");
    toast({ variant: "error", title: message });
  }

  /**
   * Books each waiting transaction to the account chosen for it (with its
   * memo as the narration); one without a category is left. One toast says
   * what happened, the old app's words; a refusal for an account that opens
   * after the transaction says so in ours.
   */
  async function post(rows: readonly { entry: InboxEntry; draft: InboxDraft | undefined }[], categories: readonly InboxCategory[]): Promise<void> {
    const ready = rows.filter((row) => (row.draft?.account ?? "") !== "");
    const waiting = rows.length - ready.length;
    if (rows.length === 1 && ready.length === 0) {
      toast({ variant: "error", title: "Select a category first" });
      return;
    }
    const posted: string[] = [];
    const refusals: string[] = [];
    try {
      for (let start = 0; start < ready.length; start += PER_CALL) {
        const items = ready.slice(start, start + PER_CALL).map(({ entry, draft }) => ({ transactionId: entry.transactionId, account: draft?.account ?? "", narration: draft?.memo.trim() || null }));
        const { classifyBankTransactions } = await ask<ClassifyBankTransactionsMutation>(ClassifyBankTransactionsDocument.toString(), { items });
        for (const booking of classifyBankTransactions) {
          if (booking.ok) posted.push(booking.transactionId);
          else {
            const row = ready.find(({ entry }) => entry.transactionId === booking.transactionId);
            refusals.push(row ? bookingRefusal(booking, row.entry.date, row.draft?.account ?? "", categories) : (booking.message ?? booking.code ?? "Not posted."));
          }
        }
      }
    } catch (error) {
      failed(error);
    }
    if (posted.length > 0) {
      onDone(posted);
      onChanged();
    }
    const stillWaiting = waiting > 0 ? `${waiting} still need a category.` : undefined;
    if (rows.length === 1 && posted.length === 1) toast({ variant: "success", title: "Transaction posted" });
    else if (posted.length > 0) toast({ variant: "success", title: `${posted.length} ${transactionsWord(posted.length)} posted`, description: stillWaiting });
    else if (refusals.length === 0) toast({ variant: "info", title: "Nothing was posted", description: stillWaiting });
    if (refusals.length > 0) toast({ variant: "error", title: refusals[0] });
  }

  /** Excludes waiting transactions: never booked, never fetched again. */
  async function exclude(entries: readonly InboxEntry[]): Promise<void> {
    const excluded: string[] = [];
    const refusals: string[] = [];
    try {
      for (let start = 0; start < entries.length; start += PER_CALL) {
        const items = entries.slice(start, start + PER_CALL).map((entry) => ({ transactionId: entry.transactionId }));
        const { ignoreBankTransactions } = await ask<IgnoreBankTransactionsMutation>(IgnoreBankTransactionsDocument.toString(), { items });
        for (const booking of ignoreBankTransactions) {
          if (booking.ok) excluded.push(booking.transactionId);
          else refusals.push(booking.message ?? booking.code ?? "Not excluded.");
        }
      }
    } catch (error) {
      failed(error);
    }
    if (excluded.length > 0) {
      onDone(excluded);
      onChanged();
      toast({ variant: "success", title: entries.length === 1 ? "Transaction excluded" : `${excluded.length} ${transactionsWord(excluded.length)} excluded` });
    }
    if (refusals.length > 0) toast({ variant: "error", title: refusals[0] });
  }

  /** *Update*: every connected bank's new posted transactions into the inbox. */
  async function update(banks: readonly ConnectedBank[]): Promise<void> {
    let added = 0;
    try {
      for (const bank of banks) {
        const { fetchBankTransactions } = await ask<FetchBankTransactionsMutation>(FetchBankTransactionsDocument.toString(), { itemId: bank.itemId });
        added += fetchBankTransactions.added;
        if (fetchBankTransactions.stoppedBy) toast({ variant: "error", title: fetchBankTransactions.stoppedBy });
      }
    } catch (error) {
      failed(error, UPDATE_NEEDS_ADMIN);
      if (added === 0) return;
    }
    onChanged();
    toast({ variant: added > 0 ? "success" : "info", title: added > 0 ? `${added} new ${transactionsWord(added)}` : "You're up to date" });
  }

  return { post, exclude, update };
}
