import Big from "big.js";

import { ENTRY_METADATA_KEYS, JOURNAL_ENTRY_TYPE, entryReference, lineMemo, reversalReference } from "@/lib/transactions/entry-metadata";
import { lineProject } from "@/lib/projects/projects";
import { blankLine, defaultReversalDate, reversalNarration, STARTING_LINE_COUNT, type JournalLine } from "@/lib/transactions/journal-entry";
import type { TransactionEntry } from "@/lib/transactions/transaction-rows";

/**
 * Whether *Reverse* is offered for an entry (docs/parity/transactions.md,
 * *One transaction*): a journal entry the form can hold. `not-journal` for
 * any other type or none; `does-not-fit` for several currencies, or a cost
 * or price, until the form of docs/parity/editing.md part 2.
 */
export type Reversibility = "reversible" | "not-journal" | "does-not-fit";

export function reversibility(entry: Pick<TransactionEntry, "metadata" | "postings">): Reversibility {
  if (entry.metadata.find((each) => each.key === ENTRY_METADATA_KEYS.type)?.value !== JOURNAL_ENTRY_TYPE) return "not-journal";
  const currencies = new Set(entry.postings.map((posting) => posting.amount.currency));
  if (currencies.size !== 1 || entry.postings.some((posting) => posting.cost || posting.price)) return "does-not-fit";
  return "reversible";
}

/** What *Reverse* fills the Journal Entry form with; nothing is saved until the person saves it. */
export type ReversalForm = {
  date: string;
  reference: string;
  currency: string;
  memo: string;
  lines: JournalLine[];
  /** The entry had a payee or line descriptions, which the form can't hold yet: a note says so. */
  leftOut: boolean;
  /** The reversed entry's date: a journal date before it gets a note. */
  reversedDate: string;
};

/** The opposite entry: dated the first of the month after, number `<no.>-R`, each debit a credit and each credit a debit, in the line's project. */
export function reversalForm(entry: TransactionEntry): ReversalForm {
  const lines = entry.postings.map((posting) => {
    const amount = new Big(posting.amount.number);
    // A debit (above zero) becomes a credit, and the other way round.
    return { ...blankLine(), account: posting.account, debit: amount.lt(0) ? amount.abs().toFixed() : "", credit: amount.gt(0) ? amount.toFixed() : "", project: lineProject(posting.metadata, entry.metadata) };
  });
  return {
    date: defaultReversalDate(entry.date),
    reference: reversalReference(entryReference(entry.metadata)),
    currency: entry.postings[0]?.amount.currency ?? "",
    memo: reversalNarration(entry.narration, entry.date),
    lines: [...lines, ...Array.from({ length: Math.max(0, STARTING_LINE_COUNT - lines.length) }, blankLine)],
    leftOut: Boolean(entry.payee?.trim()) || entry.postings.some((posting) => lineMemo(posting.metadata) !== ""),
    reversedDate: entry.date
  };
}
