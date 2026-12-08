"use client";

import { SplitBankTransactionDocument, type ClassifyInput, type SplitBankTransactionMutation } from "@/graphql/generated/ledger/split-bank-transaction";
import type { InboxEntry } from "@/lib/banking/inbox";
import type { InboxCategory } from "@/lib/banking/inbox-categories";
import { openEarlierQuestion, openingFrom, type BankSide, type LateAccount } from "@/lib/banking/open-earlier";
import { lateFromNode, lateSplitAccounts, splitLinesInput, type SplitLine } from "@/lib/banking/split";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { sendLedgerRequests } from "@/lib/gl-node/use-ledger-query";
import type { IsoDate } from "@/lib/reports/dates";

/** What became of a split: booked; not, with why; or not, because the person cancelled opening an account earlier (nothing to say). */
export type SplitOutcome = { posted: true } | { posted: false; error: string | null };

export type SplitPostOptions = {
  entry: InboxEntry;
  categories: readonly InboxCategory[];
  bankSide: BankSide | null;
  canOpenEarlier: boolean;
  openEarlier: (late: readonly LateAccount[], date: IsoDate, from: IsoDate) => Promise<boolean>;
  /** The bank account's waiting dates: an account opened earlier opens from the oldest. */
  waitingDates: readonly IsoDate[];
};

/**
 * Books a split (docs/parity/bank-transactions.md, *Split*). Accounts that
 * open after the transaction are opened earlier first, one dialog for them
 * all; gl-node's `notOpen` asks the same way for any the screen didn't know
 * of, and the split is sent once more.
 */
export function useSplitPost({ entry, categories, bankSide, canOpenEarlier, openEarlier, waitingDates }: SplitPostOptions) {
  const { active } = useCompanies();

  return async function postSplit(lines: readonly SplitLine[], memo: string): Promise<SplitOutcome> {
    if (!active) return { posted: false, error: null };
    const from = openingFrom(entry.date, waitingDates);
    if (canOpenEarlier && !(await openEarlier(lateSplitAccounts(entry.date, lines, categories, bankSide), entry.date, from))) return { posted: false, error: null };
    const item: ClassifyInput = { transactionId: entry.transactionId, lines: splitLinesInput(lines, entry.amount), narration: memo.trim() || null };
    try {
      for (let attempt = 1; ; attempt += 1) {
        const [answer] = (await sendLedgerRequests(active, [{ operation: SplitBankTransactionDocument.toString(), variables: { items: [item] } }], new AbortController().signal)) as [SplitBankTransactionMutation];
        const [booking] = answer.classifyBankTransactions;
        if (booking.ok) return { posted: true };
        const late = lateFromNode(booking.notOpen, categories, bankSide);
        if (late === null) return { posted: false, error: booking.message ?? booking.code ?? "Not posted." };
        if (!canOpenEarlier || attempt > 1) return { posted: false, error: openEarlierQuestion(late, entry.date, from).message };
        if (!(await openEarlier(late, entry.date, from))) return { posted: false, error: null };
      }
    } catch (error) {
      return { posted: false, error: connectionErrorMessage(error, active.nodeUrl) };
    }
  };
}
