import Big from "big.js";

import type { JournalEntryAccountsQuery, TransactionInput } from "@/graphql/generated/ledger/journal-entry";
import { accountNames, shownName, shownPathUnderRoot } from "@/lib/accounts/account-display";
import { BALANCE_SHEET_ROOTS } from "@/lib/accounts/account-type-keys";
import type { LateAccount } from "@/lib/banking/open-earlier";
import { splitAmount, splitLinesInput, splitTotals, type SplitLine } from "@/lib/banking/split";
import type { Amount } from "@/lib/money/amounts";
import { formatAmount } from "@/lib/money/format-amount";
import { PROJECT_KEY } from "@/lib/projects/projects";
import { shownEntryType, type RegisterEntryType } from "@/lib/register/entry-types";
import { isIsoDate, type IsoDate } from "@/lib/reports/dates";
import { ENTRY_METADATA_KEYS, entryMetadata, entryReference, nextReference } from "@/lib/transactions/entry-metadata";
import { currencyChoices } from "@/lib/transactions/journal-entry";

/**
 * Entering a transaction in a register's own row (docs/parity/register.md,
 * *Entering transactions*). Only the row imports this, so it loads when
 * *Add* is clicked.
 */

export type EntryAccount = JournalEntryAccountsQuery["accounts"][number];

type ScreenRow = { payee: string | null; otherAccounts: readonly string[]; entryMetadata: readonly { key: string; value: string }[] };

/** The row's type: one it enters, or null for an entry edited in it that it can't hold as one (a journal entry, the bank's). */
export type RowType = RegisterEntryType | null;

/** The amount column a type takes: 0, stored negative (*Payment*, *Charge*); 1, positive (*Deposit*, a card's *Payment*); null, either. */
export function typeColumn(type: RowType): 0 | 1 | null {
  if (type === null || type === "transfer") return null;
  return type === "deposit" || type === "cc-credit" ? 1 : 0;
}

/** Whether a type may post to an account: never the register's own; balance sheet accounts only for a transfer. */
export function mayPostTo(type: RowType, account: string, own: string): boolean {
  return account !== own && (type !== "transfer" || BALANCE_SHEET_ROOTS.includes(account.split(":")[0]));
}

/** One more than the highest check number among the rows on screen; "" when none of them is a numbered check. */
export function nextCheckNumber(rows: readonly ScreenRow[]): string {
  const numbers = rows.filter((row) => shownEntryType(row.entryMetadata) === "Check").map((row) => entryReference(row.entryMetadata).trim()).filter((number) => /^\d+$/.test(number));
  if (numbers.length === 0) return "";
  return nextReference(numbers.reduce((highest, number) => (BigInt(number) > BigInt(highest) ? number : highest)));
}

/** The payees of the rows on screen, each once, by name. */
export function knownPayees(rows: readonly ScreenRow[]): string[] {
  return [...new Set(rows.flatMap((row) => (row.payee?.trim() ? [row.payee.trim()] : [])))].sort((first, second) => first.localeCompare(second));
}

/** The account last used for a payee: of the rows on screen (newest first), the first to a single account that's in `allowed`. */
export function accountForPayee(payee: string, rows: readonly ScreenRow[], allowed: readonly string[]): string {
  const wanted = payee.trim().toLowerCase();
  if (wanted === "") return "";
  return rows.find((row) => row.payee?.trim().toLowerCase() === wanted && row.otherAccounts.length === 1 && allowed.includes(row.otherAccounts[0]))?.otherAccounts[0] ?? "";
}

/** The currencies the register's account takes: its own, or the books' when it takes any. */
export function rowCurrencies(accounts: readonly EntryAccount[], own: string): string[] {
  const takes = accounts.find((account) => account.name === own)?.currencies ?? [];
  return takes.length > 0 ? [...takes] : currencyChoices(accounts);
}

/** The row as filled in; `lines` null for one account, whose line then has `project` (its id, "" for none; docs/parity/projects.md, part 5). */
export type EntryRowForm = { type: RowType; date: string; reference: string; payee: string; account: string; project: string; memo: string; amount: string; column: 0 | 1; currency: string; lines: readonly SplitLine[] | null };

/** The register account's own line, in its stored sign; zero until an amount above zero is typed. */
export function ownAmount(form: Pick<EntryRowForm, "amount" | "column" | "currency">): Amount {
  const typed = splitAmount(form.amount);
  if (typed === null || typed.lte(0)) return { number: "0", currency: form.currency };
  const decimals = (form.amount.split(".")[1] ?? "").replace(/\D/g, "").length;
  return { number: `${form.column === 0 ? "-" : ""}${typed.toFixed(Math.max(2, decimals))}`, currency: form.currency };
}

export type EntryRowCheck = { ok: true; input: TransactionInput } | { ok: false; error: string };

const ENTER_AMOUNT = "Enter an amount.";
const NOT_A_NUMBER = "Amounts are numbers, like 1250.50.";

/** Why a typed amount can't be saved, or null. */
function amountProblem(text: string, minusAllowed: boolean): string | null {
  if (text.trim() === "") return ENTER_AMOUNT;
  const typed = splitAmount(text);
  if (typed === null || (!minusAllowed && typed.lt(0))) return NOT_A_NUMBER;
  return typed.eq(0) ? ENTER_AMOUNT : null;
}

/** The row's keys: its type and number; with no type (an entry edited in it), the number alone, the entry's own type kept. */
function rowMetadata(form: EntryRowForm): TransactionInput["metadata"] {
  const keys = entryMetadata(form.type ?? "", form.reference);
  return form.type === null ? keys.filter((each) => each.key !== ENTRY_METADATA_KEYS.type) : keys;
}

/**
 * A line's project as sent: the one the row holds. The row keeps one off an
 * account that isn't income or an expense, but for one saved there, which
 * goes back as it was.
 */
function projectKeys(project: string): { key: string; value: string }[] {
  return project === "" ? [] : [{ key: PROJECT_KEY, value: project }];
}

/** The entry gl-node is sent (its `ui-id` is added then), or why it can't be: the register's line, then the other side, one line or the split's. */
export function checkEntryRow(form: EntryRowForm, own: string): EntryRowCheck {
  if (!isIsoDate(form.date)) return { ok: false, error: "Date is required." };
  const lines = form.lines;
  if (lines === null ? form.account === "" : lines.some((line) => line.account === "")) return { ok: false, error: "Select an account." };
  const problem = amountProblem(form.amount, false) ?? lines?.map((line) => amountProblem(line.amount, true)).find((each) => each !== null) ?? null;
  if (problem !== null) return { ok: false, error: problem };
  const amount = ownAmount(form);
  const opposite = (number: string) => ({ number: number.startsWith("-") ? number.slice(1) : `-${number}`, currency: form.currency });
  if (lines !== null && !new Big(splitTotals(lines, amount).difference).eq(0)) {
    return { ok: false, error: `The lines must add up to ${formatAmount({ number: new Big(amount.number).abs().toFixed(), currency: form.currency })}.` };
  }
  const others =
    lines === null
      ? [{ account: form.account, amount: opposite(amount.number), metadata: projectKeys(form.project) }]
      : splitLinesInput(lines, amount).map((line, index) => ({ account: line.account, amount: opposite(line.amount), metadata: [...(line.metadata ?? []).filter((each) => each.key !== PROJECT_KEY), ...projectKeys(lines[index].project)] }));
  return {
    ok: true,
    input: { date: form.date, payee: form.payee.trim() || null, narration: form.memo.trim() || null, metadata: rowMetadata(form), postings: [{ account: own, amount }, ...others] }
  };
}

/**
 * Every account the entry posts to that opens after its date, each once, the
 * register's own last (named by its last part); `own` null for an entry of
 * no register's, such as the Journal Entry form's.
 */
export function lateEntryAccounts(input: TransactionInput, accounts: readonly EntryAccount[], own: string | null): LateAccount[] {
  const names = [...new Set(input.postings.map((posting) => posting.account).filter((name) => name !== own)), ...(own === null ? [] : [own])];
  const opened = new Map<string, IsoDate>(accounts.map((account) => [account.name, account.openedOn]));
  const shown = accountNames(accounts);
  return names.flatMap((name) => {
    const openedOn = opened.get(name);
    if (openedOn === undefined || openedOn <= input.date) return [];
    return [{ name, label: name === own ? shownName(shown, name) : shownPathUnderRoot(shown, name), openedOn }];
  });
}
