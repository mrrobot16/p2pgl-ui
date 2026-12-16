"use client";

import { useState } from "react";

import { useToast } from "@/components/ui/toast/toast-context";
import { ClassifyBankTransactionsDocument, IgnoreBankTransactionsDocument, type ClassifyBankTransactionsMutation, type IgnoreBankTransactionsMutation } from "@/graphql/generated/ledger/bank-inbox";
import { EMPTY_DRAFT, classifyItem, transactionsWord, type InboxDraft, type InboxEntry } from "@/lib/banking/inbox";
import { bookingRefusal, type InboxCategory } from "@/lib/banking/inbox-categories";
import type { BankSide } from "@/lib/banking/open-earlier";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { GlNodeError } from "@/lib/gl-node/client";
import { sendLedgerRequests } from "@/lib/gl-node/use-ledger-query";

/** gl-node books, excludes or restores up to this many in one call. */
export const PER_CALL = 200;

const DRAFTS_KEY = "newgl:bank-inbox-drafts";

/**
 * The category, memo and project chosen for each waiting transaction, kept
 * for the browser session until it's posted
 * (docs/parity/bank-transactions.md), per company.
 */
export function useInboxDrafts(company: string) {
  const storageKey = `${DRAFTS_KEY}:${company}`;
  // The company gate renders this only in the browser, so storage can be read here.
  const [drafts, setDrafts] = useState<Record<string, InboxDraft>>(() => {
    try {
      // One kept before a draft had a project has none.
      const kept = JSON.parse(window.sessionStorage.getItem(storageKey) ?? "{}") as Record<string, Partial<InboxDraft>>;
      return Object.fromEntries(Object.entries(kept).map(([transactionId, draft]) => [transactionId, { ...EMPTY_DRAFT, ...draft }]));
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
 * Posting and excluding (docs/parity/bank-transactions.md), each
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
  async function post(rows: readonly { entry: InboxEntry; draft: InboxDraft | undefined }[], categories: readonly InboxCategory[], bankSide: BankSide | null = null): Promise<void> {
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
        const items = ready.slice(start, start + PER_CALL).map(({ entry, draft }) => classifyItem(entry, draft ?? EMPTY_DRAFT));
        const { classifyBankTransactions } = await ask<ClassifyBankTransactionsMutation>(ClassifyBankTransactionsDocument.toString(), { items });
        for (const booking of classifyBankTransactions) {
          if (booking.ok) posted.push(booking.transactionId);
          else {
            const row = ready.find(({ entry }) => entry.transactionId === booking.transactionId);
            refusals.push(row ? bookingRefusal(booking, row.entry.date, row.draft?.account ?? "", categories, bankSide) : (booking.message ?? booking.code ?? "Not posted."));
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

  return { post, exclude };
}
