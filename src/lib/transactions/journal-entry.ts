import Big from "big.js";

import type { JournalEntryAccountsQuery, TransactionInput } from "@/graphql/generated/ledger/journal-entry";
import { accountNamedBy, accountNames, shownPath, type AccountNames } from "@/lib/accounts/account-display";
import { ENTRY_METADATA_KEYS, entryReference, journalEntryMetadata, REFERENCE_MAXIMUM_LENGTH, reversalReference } from "@/lib/transactions/entry-metadata";
import { formatAmount } from "@/lib/money/format-amount";
import { PROJECT_KEY, projectName, projectNamedBy, takesProject, type Project } from "@/lib/projects/projects";
import { formatShortDate, isIsoDate, isoDateOf, type IsoDate } from "@/lib/reports/dates";

export type FormAccount = JournalEntryAccountsQuery["accounts"][number];

type Amount = { number: string; currency: string };
type Metadata = { key: string; value: string };

/**
 * What a saved entry's line carries that the form shows and sends back as
 * it was (docs/parity/editing.md, part 2): its cost and price as gl-node
 * showed them (`price` the whole line's when `totalPrice`), whether it is
 * the bank's line, and its other `ui-` keys (not its description or its
 * project, which the form shows).
 */
export type KeptLine = { cost: Amount | null; price: Amount | null; totalPrice: boolean; bankLine: boolean; metadata: Metadata[] };

/**
 * A line of the form as typed: the account's name, the two amounts and its
 * description, as text; its own currency where the entry has several (""
 * is the form's *Currency*); its project's id ("" for none,
 * docs/parity/projects.md); what a saved line keeps (null on a new one).
 */
export type JournalLine = { key: string; account: string; debit: string; credit: string; description: string; currency: string; project: string; kept: KeptLine | null };

/** Lines the form starts with, as the old app's. */
export const STARTING_LINE_COUNT = 8;

let lineCount = 0;

export function blankLine(): JournalLine {
  lineCount += 1;
  return { key: `journal-line-${lineCount}`, account: "", debit: "", credit: "", description: "", currency: "", project: "", kept: null };
}

/** A line's amount can't change: it has a cost or a price, or it's the bank's. */
export function amountLocked(line: JournalLine): boolean {
  return line.kept !== null && (line.kept.cost !== null || line.kept.price !== null || line.kept.totalPrice || line.kept.bankLine);
}

/** A line's account can't change, and it can't be removed: it has a total price, or it's the bank's. */
export function lineFixed(line: JournalLine): boolean {
  return line.kept !== null && (line.kept.totalPrice || line.kept.bankLine);
}

/** The currency a line is in: its own, else the form's. */
export function lineCurrency(line: JournalLine, currency: string): string {
  return (line.currency || currency).trim();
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

/**
 * `line` on `account`. A project stays only on an income or expense line
 * (docs/parity/projects.md, part 2): another account clears it; no account
 * leaves it for the one chosen next.
 */
export function withAccount(line: JournalLine, account: string): JournalLine {
  return { ...line, account, project: account === "" || takesProject(account) ? line.project : "" };
}

/** The project a new line on `account` starts with (a copy's, a pasted row's): `project` when the account takes one. */
export function projectOnNewLine(account: string, project: string): string {
  return takesProject(account) ? project : "";
}

/** A line the person used: one with an account, an amount, a description or a project. */
export function isUsed(line: JournalLine): boolean {
  return line.account !== "" || line.debit.trim() !== "" || line.credit.trim() !== "" || line.description.trim() !== "" || line.project !== "";
}

/** Each currency's debits and credits, in the order the lines first use them; the form's currency alone when none is typed. */
export function currencyTotals(lines: readonly JournalLine[], currency: string): { currency: string; debit: Big; credit: Big }[] {
  const totals = new Map<string, { currency: string; debit: Big; credit: Big }>();
  for (const line of lines) {
    if (line.debit.trim() === "" && line.credit.trim() === "") continue;
    const lineIn = lineCurrency(line, currency);
    const total = totals.get(lineIn) ?? { currency: lineIn, debit: new Big(0), credit: new Big(0) };
    totals.set(lineIn, { currency: lineIn, debit: total.debit.plus(amountOf(line.debit) ?? 0), credit: total.credit.plus(amountOf(line.credit) ?? 0) });
  }
  return totals.size > 0 ? [...totals.values()] : [{ currency: currency.trim(), debit: new Big(0), credit: new Big(0) }];
}

/** Whether the form can check debits against credits: one currency, and no cost or price (else gl-node weighs them). */
function weighedInOne(lines: readonly JournalLine[], currency: string): boolean {
  return new Set(lines.map((line) => lineCurrency(line, currency))).size <= 1 && !lines.some((line) => line.kept !== null && (line.kept.cost !== null || line.kept.price !== null));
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

/**
 * What *Save* fills in before checking (docs/parity/transactions.md, 6b):
 * when exactly one line has an account and no amount, and the other lines'
 * debits and credits (all numbers) differ, that line gets the difference on
 * the short side, and the form says so instead of saving. Null when there's
 * nothing to fill, so the checks below speak.
 */
export function balancingFill(lines: readonly JournalLine[], currency: string): { lines: JournalLine[]; message: string } | null {
  const blank = (text: string) => typedNumber(text) === "";
  const missing = lines.flatMap((line, index) => (line.account !== "" && blank(line.debit) && blank(line.credit) ? [index] : []));
  if (missing.length !== 1 || currency.trim() === "" || !weighedInOne(lines.filter(isUsed), currency)) return null;
  if (lines.some((line) => amountOf(line.debit) === null || amountOf(line.credit) === null)) return null;
  const totals = columnTotals(lines);
  const difference = totals.debit.minus(totals.credit);
  if (difference.eq(0)) return null;
  const [index] = missing;
  const side = difference.gt(0) ? "credit" : "debit";
  // Cents at least, as typed amounts are; more places when the others have them.
  const exact = difference.abs().toFixed();
  const amount = (exact.split(".")[1]?.length ?? 0) > 2 ? exact : difference.abs().toFixed(2);
  return {
    lines: lines.map((line, position) => (position === index ? { ...line, [side]: amount } : line)),
    message: `Line ${index + 1}'s ${side} was filled in with ${formatAmount({ number: amount, currency: currency.trim() })} to balance the entry. Check it and save again.`
  };
}

export type EntryCheck = { ok: true; input: TransactionInput } | { ok: false; error: string };

/** The form's fields, as typed. */
export type JournalForm = { date: string; reference: string; payee: string; currency: string; memo: string; lines: readonly JournalLine[] };

/** A line's keys as sent: those it keeps, its description (`ui-memo`) when one is typed, and its project when one is chosen. */
function lineMetadata(line: JournalLine): Metadata[] {
  const description = line.description.trim();
  return [
    ...(line.kept?.metadata ?? []),
    ...(description === "" ? [] : [{ key: ENTRY_METADATA_KEYS.lineMemo, value: description }]),
    ...(line.project === "" ? [] : [{ key: PROJECT_KEY, value: line.project }])
  ];
}

/**
 * The entry gl-node is sent, or why it can't be (the old app's words where
 * it had them): a posting per used line, debits positive and credits
 * negative, each amount as typed, in its line's currency, with the cost,
 * price and keys a saved line keeps; the payee; the memo is the narration;
 * the entry's type and *Journal no.* as its metadata (its `ui-id` is added
 * when it's sent). Debits must equal credits in one currency with no cost
 * or price; otherwise gl-node weighs them.
 */
export function checkEntry(form: JournalForm, accounts: readonly FormAccount[]): EntryCheck {
  if (!isIsoDate(form.date)) return { ok: false, error: "Enter the journal date." };
  if (form.reference.trim().length > REFERENCE_MAXIMUM_LENGTH) return { ok: false, error: "Journal no. can be at most 1,000 characters." };
  if (form.payee.trim().length > REFERENCE_MAXIMUM_LENGTH) return { ok: false, error: "Payee can be at most 1,000 characters." };
  const used = form.lines.filter(isUsed);
  if (used.some((line) => line.description.trim().length > REFERENCE_MAXIMUM_LENGTH)) return { ok: false, error: "A line's description can be at most 1,000 characters." };
  if (used.some((line) => lineCurrency(line, form.currency) === "")) return { ok: false, error: "Choose the currency." };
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
    return takes.length > 0 && !takes.includes(lineCurrency(line, form.currency));
  });
  if (refusing) return { ok: false, error: `${refusing.account} doesn't take ${lineCurrency(refusing, form.currency)}.` };
  if (weighedInOne(used, form.currency)) {
    const totals = columnTotals(used);
    if (!totals.debit.eq(totals.credit)) {
      const currency = lineCurrency(used[0], form.currency);
      return { ok: false, error: `Debits and credits must be equal (difference ${formatAmount({ number: totals.debit.minus(totals.credit).abs().toFixed(), currency })}).` };
    }
  }
  const memo = form.memo.trim();
  const payee = form.payee.trim();
  return {
    ok: true,
    input: {
      date: form.date,
      ...(payee === "" ? {} : { payee }),
      narration: memo === "" ? null : memo,
      metadata: journalEntryMetadata(form.reference),
      postings: amounts.map(({ line, debit }) => {
        const metadata = lineMetadata(line);
        return {
          account: line.account,
          amount: { number: debit.gt(0) ? typedNumber(line.debit) : `-${typedNumber(line.credit)}`, currency: lineCurrency(line, form.currency) },
          ...(line.kept?.cost ? { cost: line.kept.cost } : {}),
          ...(line.kept?.price ? { price: line.kept.price } : {}),
          ...(metadata.length > 0 ? { metadata } : {})
        };
      })
    }
  };
}

/** A reversal's description: *Reversal of "Accrued wages" of 2026-12-31*, or *of the journal entry* without one. */
export function reversalNarration(narration: string | null | undefined, date: string): string {
  return `Reversal of ${narration ? `"${narration}"` : "the journal entry"} of ${date}`;
}

/** The entry that undoes `input` on `date`: every debit and credit swapped, each line in its project, so the project's figures go back too; its number the entry's with `-R`. */
export function reversalOf(input: TransactionInput, date: IsoDate): TransactionInput {
  return {
    date,
    narration: reversalNarration(input.narration, input.date),
    metadata: journalEntryMetadata(reversalReference(entryReference(input.metadata))),
    postings: input.postings.map((posting) => {
      const project = (posting.metadata ?? []).filter((each) => each.key === PROJECT_KEY);
      return {
        account: posting.account,
        amount: posting.amount ? { number: new Big(posting.amount.number).times(-1).toFixed(), currency: posting.amount.currency } : null,
        ...(project.length > 0 ? { metadata: project } : {})
      };
    })
  };
}

/**
 * The note under a reversal's date (docs/parity/transactions.md): when it's
 * before the entry it reverses, a slip more often than not. Saving still
 * works; the same day, or a date not yet whole, says nothing.
 */
export function reversalDateNote(reversalDate: string, entryDate: string | null): string | null {
  if (entryDate === null || !isIsoDate(reversalDate) || !isIsoDate(entryDate) || reversalDate >= entryDate) return null;
  return `Dated before the entry it reverses (${formatShortDate(entryDate)}).`;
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
  const kept = lines.filter((line) => lineFixed(line) || hasValue(line.debit) || hasValue(line.credit));
  return kept.length >= 2 ? kept : [...kept, ...Array.from({ length: 2 - kept.length }, blankLine)];
}

function csvCell(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

/**
 * *Export CSV*: the used lines as Account (the name shown, with its path),
 * Debits, Credits, Description; and Project (its name) for a company that
 * has projects.
 */
export function linesAsCsv(lines: readonly JournalLine[], names: AccountNames, projects: readonly Project[] | null = null): string {
  const withProjects = projects !== null && projects.length > 0;
  const rows = [
    ["Account", "Debits", "Credits", "Description", ...(withProjects ? ["Project"] : [])],
    ...lines.filter(isUsed).map((line) => [line.account === "" ? "" : shownPath(names, line.account), line.debit, line.credit, line.description, ...(withProjects ? [line.project === "" ? "" : projectName(projects, line.project)] : [])])
  ];
  return rows.map((row) => row.map(csvCell).join(",")).join("\n");
}

/**
 * *Paste Excel*: rows of Account, Debits, Credits, Description (tab or comma
 * separated), accounts matched by their name in the books or the one
 * shown with its path, any case (an unknown one is left empty); a header
 * row is skipped. A fifth cell names the line's project, by its name or
 * id (one unknown or completed is left out, as is any on a line that
 * isn't income or an expense). The form keeps eight lines at least.
 */
export function linesFromPaste(text: string, accounts: readonly FormAccount[], projects: readonly Project[] | null = null): JournalLine[] {
  const names = accountNames(accounts);
  const known = accounts.map((account) => account.name);
  const rows = text
    .split(/\r?\n/)
    .filter((row) => row.trim() !== "")
    .map((row) => row.split(row.includes("\t") ? "\t" : ",").map((cell) => cell.trim().replace(/^"(.*)"$/, "$1")));
  const lines = rows
    .filter(([account = ""]) => account.toLowerCase() !== "account")
    .map(([typedAccount = "", debit = "", credit = "", description = "", project = ""]) => {
      const account = accountNamedBy(names, known, typedAccount) ?? "";
      return { ...blankLine(), account, debit: debit.replace(/[$,]/g, ""), credit: credit.replace(/[$,]/g, ""), description, project: projectOnNewLine(account, projectNamedBy(projects ?? [], project)) };
    });
  while (lines.length < STARTING_LINE_COUNT) lines.push(blankLine());
  return lines;
}
