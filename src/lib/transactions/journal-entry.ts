import Big from "big.js";

import type { JournalEntryAccountsQuery, TransactionInput } from "@/graphql/generated/ledger/journal-entry";
import { entryReference, journalEntryMetadata, REFERENCE_MAXIMUM_LENGTH, reversalReference } from "@/lib/transactions/entry-metadata";
import { formatAmount } from "@/lib/money/format-amount";
import { isIsoDate, isoDateOf, type IsoDate } from "@/lib/reports/dates";

export type FormAccount = JournalEntryAccountsQuery["accounts"][number];

/** A line of the form as typed: the account's name and the two amounts, as text. */
export type JournalLine = { key: string; account: string; debit: string; credit: string };

/** Lines the form starts with, as the old app's. */
export const STARTING_LINE_COUNT = 8;

let lineCount = 0;

export function blankLine(): JournalLine {
  lineCount += 1;
  return { key: `journal-line-${lineCount}`, account: "", debit: "", credit: "" };
}

export function startingLines(): JournalLine[] {
  return Array.from({ length: STARTING_LINE_COUNT }, blankLine);
}

/** A typed amount as gl-node is sent it, as typed (`1250.50`, `.5` as `0.5`), without `$`, `,` or spaces; "" for none. */
function typedNumber(text: string): string {
  const cleaned = text.replace(/[$,\s]/g, "");
  return cleaned.startsWith(".") ? `0${cleaned}` : cleaned;
}

/** A typed amount, or null when it isn't a plain positive decimal (`1250.50`; a `$` or `,` is let through). */
function amountOf(text: string): Big | null {
  const cleaned = typedNumber(text);
  if (cleaned === "") return new Big(0);
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  return new Big(cleaned);
}

/** A line the person used: one with an account or an amount. */
function isUsed(line: JournalLine): boolean {
  return line.account !== "" || line.debit.trim() !== "" || line.credit.trim() !== "";
}

/** The *Total* row: each column's typed amounts added up (the ones that are numbers). */
export function columnTotals(lines: readonly JournalLine[]): { debit: Big; credit: Big } {
  return lines.reduce(
    (totals, line) => ({ debit: totals.debit.plus(amountOf(line.debit) ?? 0), credit: totals.credit.plus(amountOf(line.credit) ?? 0) }),
    { debit: new Big(0), credit: new Big(0) }
  );
}

/** The open accounts a line may post to, by name. */
export function openAccounts(accounts: readonly FormAccount[]): FormAccount[] {
  return accounts.filter((account) => account.closedOn === null).sort((first, second) => first.name.localeCompare(second.name));
}

/** The currencies the open accounts take, the most used first; the form's default is the first. */
export function currencyChoices(accounts: readonly FormAccount[]): string[] {
  const counts = new Map<string, number>();
  for (const account of openAccounts(accounts)) for (const currency of account.currencies) counts.set(currency, (counts.get(currency) ?? 0) + 1);
  return [...counts].sort(([firstCurrency, first], [secondCurrency, second]) => second - first || firstCurrency.localeCompare(secondCurrency)).map(([currency]) => currency);
}

export type EntryCheck = { ok: true; input: TransactionInput } | { ok: false; error: string };

/**
 * The entry gl-node is sent, or why it can't be (the old app's words where
 * it had them): a posting per used line, debits positive and credits
 * negative, each amount as typed, all in the form's currency; the memo is
 * the narration; the entry's type and *Journal no.* as its metadata (its
 * `ui-id` is added when it's sent).
 */
export function checkEntry(form: { date: string; reference: string; currency: string; memo: string; lines: readonly JournalLine[] }, accounts: readonly FormAccount[]): EntryCheck {
  if (!isIsoDate(form.date)) return { ok: false, error: "Enter the journal date." };
  if (form.reference.trim().length > REFERENCE_MAXIMUM_LENGTH) return { ok: false, error: "Journal no. can be at most 1,000 characters." };
  const currency = form.currency.trim();
  if (currency === "") return { ok: false, error: "Choose the currency." };
  const used = form.lines.filter(isUsed);
  if (used.length < 2) return { ok: false, error: "A journal entry needs at least two lines." };
  const amounts: { line: JournalLine; debit: Big; credit: Big }[] = [];
  for (const line of used) {
    const debit = amountOf(line.debit);
    const credit = amountOf(line.credit);
    if (debit === null || credit === null) return { ok: false, error: "Amounts are numbers, like 1250.50." };
    amounts.push({ line, debit, credit });
  }
  if (used.some((line) => line.account === "")) return { ok: false, error: "Every line with an amount needs an account." };
  if (amounts.some(({ debit, credit }) => debit.gt(0) && credit.gt(0))) return { ok: false, error: "A line can have a debit or a credit, not both." };
  if (amounts.some(({ debit, credit }) => debit.eq(0) && credit.eq(0))) return { ok: false, error: "Every line needs a debit or a credit amount." };
  const byName = new Map(accounts.map((account) => [account.name, account]));
  const refusing = used.find((line) => {
    const takes = byName.get(line.account)?.currencies ?? [];
    return takes.length > 0 && !takes.includes(currency);
  });
  if (refusing) return { ok: false, error: `${refusing.account} doesn't take ${currency}.` };
  const totals = columnTotals(used);
  if (!totals.debit.eq(totals.credit)) {
    return { ok: false, error: `Debits and credits must be equal (difference ${formatAmount({ number: totals.debit.minus(totals.credit).abs().toFixed(), currency })}).` };
  }
  const memo = form.memo.trim();
  return {
    ok: true,
    input: {
      date: form.date,
      narration: memo === "" ? null : memo,
      metadata: journalEntryMetadata(form.reference),
      postings: amounts.map(({ line, debit }) => ({ account: line.account, amount: { number: debit.gt(0) ? typedNumber(line.debit) : `-${typedNumber(line.credit)}`, currency } }))
    }
  };
}

/** The entry that undoes `input` on `date`: every debit and credit swapped; its number the entry's with `-R`. */
export function reversalOf(input: TransactionInput, date: IsoDate): TransactionInput {
  const what = input.narration ? `"${input.narration}"` : "the journal entry";
  return {
    date,
    narration: `Reversal of ${what} of ${input.date}`,
    metadata: journalEntryMetadata(reversalReference(entryReference(input.metadata))),
    postings: input.postings.map((posting) => ({ account: posting.account, amount: posting.amount ? { number: new Big(posting.amount.number).times(-1).toFixed(), currency: posting.amount.currency } : null }))
  };
}

/** The reversal's date the dialog offers: the first of the month after the entry's (the old app's). */
export function defaultReversalDate(date: string): IsoDate {
  const [year, month] = (isIsoDate(date) ? date : isoDateOf(new Date())).split("-").map(Number);
  return isoDateOf(new Date(year, month, 1));
}

/**
 * *Clear 0 Value Lines*: a line stays only when its debit or credit is
 * other than zero, whatever its account (**changed:** the old app kept a
 * line with an account and no amount). An amount that isn't a number
 * stays, so saving can say what's wrong with it. Two lines stay at least.
 */
export function withoutZeroValueLines(lines: readonly JournalLine[]): JournalLine[] {
  const hasValue = (text: string) => !(amountOf(text) ?? new Big(1)).eq(0);
  const kept = lines.filter((line) => hasValue(line.debit) || hasValue(line.credit));
  return kept.length >= 2 ? kept : [...kept, ...Array.from({ length: 2 - kept.length }, blankLine)];
}

function csvCell(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

/** *Export CSV*: the used lines as Account, Debits, Credits. */
export function linesAsCsv(lines: readonly JournalLine[]): string {
  const rows = [["Account", "Debits", "Credits"], ...lines.filter(isUsed).map((line) => [line.account, line.debit, line.credit])];
  return rows.map((row) => row.map(csvCell).join(",")).join("\n");
}

/**
 * *Paste Excel*: rows of Account, Debits, Credits (tab or comma
 * separated), accounts matched by name, any case (an unknown one is left
 * empty); a header row is skipped. The form keeps eight lines at least.
 */
export function linesFromPaste(text: string, accounts: readonly FormAccount[]): JournalLine[] {
  const byLowerName = new Map(accounts.map((account) => [account.name.toLowerCase(), account.name]));
  const rows = text
    .split(/\r?\n/)
    .filter((row) => row.trim() !== "")
    .map((row) => row.split(row.includes("\t") ? "\t" : ",").map((cell) => cell.trim().replace(/^"(.*)"$/, "$1")));
  const lines = rows
    .filter(([account = ""]) => account.toLowerCase() !== "account")
    .map(([account = "", debit = "", credit = ""]) => ({ ...blankLine(), account: byLowerName.get(account.toLowerCase()) ?? "", debit: debit.replace(/[$,]/g, ""), credit: credit.replace(/[$,]/g, "") }));
  while (lines.length < STARTING_LINE_COUNT) lines.push(blankLine());
  return lines;
}
