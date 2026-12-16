import type { EditableEntryFragment, EditEntryQuery } from "@/graphql/generated/ledger/edit-entry";
import type { TransactionInput } from "@/graphql/generated/ledger/journal-entry";
import { ENTRY_METADATA_KEYS, entryReference, lineMemo } from "@/lib/transactions/entry-metadata";
import { PROJECT_KEY, lineProject } from "@/lib/projects/projects";
import { blankLine, isUsed, lineCurrency, STARTING_LINE_COUNT, type JournalForm, type JournalLine } from "@/lib/transactions/journal-entry";

// Editing a transaction in the Journal Entry form (docs/parity/editing.md, part 2).

export type EditableEntry = EditableEntryFragment;

type Metadata = { key: string; value: string };

/** What the form doesn't show of the entry, sent back as it was: its flag, tags, links, and its `ui-` keys but the number. */
export type KeptEntry = { flag: string; tags: string[]; links: string[]; metadata: Metadata[] };

/** The form filled in with a saved entry. */
export type EditForm = JournalForm & {
  lines: JournalLine[];
  /** Lines in more than one currency: each line shows its own. */
  severalCurrencies: boolean;
  /** From the bank feed: its date and its bank line can't change. */
  fromBank: boolean;
  kept: KeptEntry;
};

/** gl-node takes `ui-` keys only; the others stay without being sent. `left`: the ones the form shows, and sends as typed. */
function ownKeys(metadata: readonly Metadata[], left: readonly string[]): Metadata[] {
  return metadata.filter((each) => each.key.startsWith("ui-") && !left.includes(each.key)).map(({ key, value }) => ({ key, value }));
}

/** An amount as the two columns show it: above zero a debit, below a credit, as gl-node wrote it. */
function columnsOf(number: string): { debit: string; credit: string } {
  return number.startsWith("-") ? { debit: "", credit: number.slice(1) } : { debit: number.replace(/^\+/, ""), credit: "" };
}

/** What a form or the register's row doesn't show of `entry`, to send back as it was. */
export function keptEntry(entry: EditableEntry): KeptEntry {
  return { flag: entry.flag, tags: [...entry.tags], links: [...entry.links], metadata: ownKeys(entry.metadata, [ENTRY_METADATA_KEYS.reference]) };
}

/**
 * The form for `entry`: its lines as they are, then two blank ones at
 * least. A line whose amount can't change keeps its own currency, as every
 * line does when the entry has several; then *Currency* above is gone, and
 * a new line starts in the one the accounts use most. A line shows the
 * project it counts under: its own, or the entry's for one typed into the
 * `.bean` (docs/parity/projects.md). A line that can't change shows only
 * its own.
 */
export function editForm(entry: EditableEntry): EditForm {
  const currencies = new Set(entry.postings.map((posting) => posting.amount.currency));
  const severalCurrencies = currencies.size > 1;
  const lines: JournalLine[] = entry.postings.map((posting) => ({
    ...blankLine(),
    account: posting.account,
    ...columnsOf(posting.amount.number),
    description: lineMemo(posting.metadata),
    project: posting.totalPrice || posting.bankLine ? lineProject(posting.metadata) : lineProject(posting.metadata, entry.metadata),
    currency: severalCurrencies || posting.cost || posting.price || posting.totalPrice || posting.bankLine ? posting.amount.currency : "",
    kept: {
      cost: posting.cost ? { number: posting.cost.number, currency: posting.cost.currency } : null,
      price: posting.price ? { number: posting.price.number, currency: posting.price.currency } : null,
      totalPrice: posting.totalPrice,
      bankLine: posting.bankLine,
      metadata: ownKeys(posting.metadata, [ENTRY_METADATA_KEYS.lineMemo, PROJECT_KEY])
    }
  }));
  return {
    date: entry.date,
    reference: entryReference(entry.metadata),
    payee: entry.payee ?? "",
    currency: severalCurrencies ? "" : (entry.postings[0]?.amount.currency ?? ""),
    memo: entry.narration ?? "",
    lines: [...lines, ...Array.from({ length: Math.max(2, STARTING_LINE_COUNT - lines.length) }, blankLine)],
    severalCurrencies,
    fromBank: entry.postings.some((posting) => posting.bankLine),
    kept: keptEntry(entry)
  };
}

/**
 * The checked entry as `editTransaction` is sent it: with what the form
 * kept, its own keys in place of a new entry's type. A project on the
 * entry itself (typed into the `.bean`) isn't sent back: the form showed
 * it on each line, and each line now says its own.
 */
export function editInput(input: TransactionInput, kept: KeptEntry): TransactionInput {
  const reference = (input.metadata ?? []).filter((each) => each.key === ENTRY_METADATA_KEYS.reference);
  return { ...input, flag: kept.flag, tags: kept.tags, links: kept.links, metadata: [...kept.metadata.filter((each) => each.key !== PROJECT_KEY), ...reference] };
}

/** What the person can change, to tell whether they did: the fields trimmed, and the lines used, each in the currency it's in. */
export function formSnapshot(form: JournalForm): string {
  return JSON.stringify({
    date: form.date,
    reference: form.reference.trim(),
    payee: form.payee.trim(),
    memo: form.memo.trim(),
    lines: form.lines.filter(isUsed).map((line) => [line.account, line.debit.trim(), line.credit.trim(), line.description.trim(), lineCurrency(line, form.currency), line.project])
  });
}

/** The question before closing the form with changes typed. */
export const DISCARD_QUESTION = { title: "Discard your changes?", message: "What you typed won't be kept.", confirmLabel: "Discard", cancelLabel: "Keep editing" };

/** Said under a bank entry's date, and why its bank line is greyed. */
export const FROM_BANK_NOTE = "The date and amount come from your bank.";

/** The current version, once the answer says the txid asked for is it; null while it doesn't (an old one's: ask for the current). */
export function currentEntry(data: EditEntryQuery | null): EditableEntry | null {
  const entry = data?.transaction ?? null;
  return entry !== null && data?.entryHistory?.currentTxid === entry.txid ? entry : null;
}
