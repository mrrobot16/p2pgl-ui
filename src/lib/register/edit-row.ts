import type { TransactionInput } from "@/graphql/generated/ledger/journal-entry";
import { splitAmount, type SplitLine } from "@/lib/banking/split";
import { PROJECT_KEY, lineProject } from "@/lib/projects/projects";
import { mayPostTo, typeColumn, type EntryRowForm, type RowType } from "@/lib/register/entry-row";
import { shownEntryType, type RegisterEntryType } from "@/lib/register/entry-types";
import { editInput, keptEntry, type EditableEntry, type KeptEntry } from "@/lib/transactions/edit-entry";
import { ENTRY_METADATA_KEYS, entryReference, lineMemo } from "@/lib/transactions/entry-metadata";

/**
 * Editing a transaction in the register's own row (docs/parity/editing.md,
 * part 3): the row of *Add check*, filled in. Only the row imports this, so
 * it loads with the click.
 */

type Metadata = { key: string; value: string };

/** Each type a register's row enters: the one an entry was entered as, when the row can hold it so. */
const ROW_TYPES: readonly RegisterEntryType[] = ["check", "deposit", "expense", "transfer", "cc-credit"];

/** The key of a split line that was one of the entry's: its keys go back with it. */
function savedLineKey(index: number): string {
  return `saved-line-${index}`;
}

/** A line's `ui-` keys (gl-node keeps the others itself), but `left`. */
function ownKeys(metadata: readonly Metadata[], left: string | null = null): Metadata[] {
  return metadata.filter((each) => each.key.startsWith("ui-") && each.key !== left).map(({ key, value }) => ({ key, value }));
}

/** The entry in the row, and what the row doesn't show of it. */
export type EditRow = {
  form: EntryRowForm;
  /** Its *Type*, greyed: the type it was entered as, else gl-node's or none. */
  typeLabel: string;
  /** From the bank feed: its date can't change. */
  fromBank: boolean;
  /** The bank's line is the register's own, or the one other line: the amount and currency can't change. */
  amountLocked: boolean;
  /** The bank's line is the other line: its account can't change, nor be split. */
  accountLocked: boolean;
  kept: KeptEntry;
  /**
   * The register's line's `ui-` keys, with the project it counts under
   * (the entry's own key isn't sent back, `editInput`); each other line's,
   * but its project, which the row shows and sends as chosen.
   */
  ownLineKeys: Metadata[];
  otherLineKeys: Metadata[][];
};

/** The other way round, as a string: `-3.00` ↔ `3.00`. */
function negated(number: string): string {
  const plain = number.replace(/^\+/, "");
  return plain.startsWith("-") ? plain.slice(1) : `-${plain}`;
}

/**
 * The row for `entry` in `own`'s register, or null when it doesn't fit and
 * opens in the form: several lines on this account (or none), several
 * currencies, a cost or price, a nil amount, or the bank's line among
 * several on the other side.
 */
export function editRow(entry: EditableEntry, own: string): EditRow | null {
  const mine = entry.postings.filter((posting) => posting.account === own);
  const others = entry.postings.filter((posting) => posting.account !== own);
  if (mine.length !== 1 || others.length === 0) return null;
  if (new Set(entry.postings.map((posting) => posting.amount.currency)).size > 1) return null;
  if (entry.postings.some((posting) => posting.cost || posting.price || posting.totalPrice)) return null;
  const ownLine = mine[0];
  const amount = splitAmount(ownLine.amount.number);
  if (amount === null || amount.eq(0)) return null;
  const otherIsBank = others.some((posting) => posting.bankLine);
  if (otherIsBank && others.length > 1) return null;

  const column: 0 | 1 = amount.lt(0) ? 0 : 1;
  // The project a line counts under, as the form shows it: its own, or the entry's (one typed into the `.bean`); the bank's line, only its own.
  const counted = (posting: EditableEntry["postings"][number]) => (posting.bankLine ? lineProject(posting.metadata) : lineProject(posting.metadata, entry.metadata));
  const ownProject = counted(ownLine);
  const written = entry.metadata.find((each) => each.key === ENTRY_METADATA_KEYS.type)?.value ?? "";
  const asWritten = ROW_TYPES.find((type) => type === written) ?? null;
  // A type the row can't hold it as (a check paid into this account, a transfer split) leaves both columns open.
  const fits = asWritten !== null && (typeColumn(asWritten) ?? column) === column && (others.length === 1 || asWritten !== "transfer") && others.every((posting) => mayPostTo(asWritten, posting.account, own));
  const type: RowType = fits ? asWritten : null;
  // Typed in the register's direction (money out: what each other line takes), as the split takes them.
  const lines: SplitLine[] | null =
    others.length === 1 ? null : others.map((posting, index) => ({ key: savedLineKey(index), account: posting.account, description: lineMemo(posting.metadata), amount: column === 0 ? posting.amount.number.replace(/^\+/, "") : negated(posting.amount.number), project: counted(posting) }));
  return {
    form: {
      type,
      date: entry.date,
      reference: entryReference(entry.metadata),
      payee: entry.payee ?? "",
      account: others.length === 1 ? others[0].account : "",
      project: others.length === 1 ? counted(others[0]) : "",
      memo: entry.narration ?? "",
      amount: ownLine.amount.number.replace(/^[+-]/, ""),
      column,
      currency: ownLine.amount.currency,
      lines
    },
    typeLabel: shownEntryType(entry.metadata),
    fromBank: entry.postings.some((posting) => posting.bankLine),
    amountLocked: ownLine.bankLine || otherIsBank,
    accountLocked: otherIsBank,
    kept: keptEntry(entry),
    ownLineKeys: [...ownKeys(ownLine.metadata, PROJECT_KEY), ...(ownProject === "" ? [] : [{ key: PROJECT_KEY, value: ownProject }])],
    otherLineKeys: others.map((posting) => ownKeys(posting.metadata, PROJECT_KEY))
  };
}

/** Typed keys first; a kept one only where none of that key was typed. */
function withKept(kept: readonly Metadata[], typed: readonly Metadata[] | null | undefined): Metadata[] {
  const typedKeys = new Set((typed ?? []).map((each) => each.key));
  return [...kept.filter((each) => !typedKeys.has(each.key)), ...(typed ?? [])];
}

/**
 * The checked row as `editTransaction` is sent it: the entry's flag, tags,
 * links and keys, and each line's: the register's line keeps its own; one
 * other line keeps its own, its description too (the row doesn't show it);
 * a split line that was the entry's keeps its own but the description,
 * which is typed. A line's project is the one the row shows.
 */
export function editRowInput(input: TransactionInput, row: EditRow, lines: readonly SplitLine[] | null): TransactionInput {
  const postings = input.postings.map((posting, index) => {
    if (index === 0) return { ...posting, metadata: withKept(row.ownLineKeys, posting.metadata) };
    if (lines === null) return { ...posting, metadata: withKept(row.otherLineKeys.length === 1 ? row.otherLineKeys[0] : [], posting.metadata) };
    const saved = row.otherLineKeys.findIndex((unused, savedIndex) => savedLineKey(savedIndex) === lines[index - 1]?.key);
    return { ...posting, metadata: withKept(saved === -1 ? [] : row.otherLineKeys[saved].filter((each) => each.key !== ENTRY_METADATA_KEYS.lineMemo), posting.metadata) };
  });
  return editInput({ ...input, postings }, row.kept);
}

/** An amount as the person meant it, `80`, `80.0` and `80.00` alike; what isn't a number as typed. */
function meant(text: string): string {
  return splitAmount(text)?.toFixed() ?? text.trim();
}

/** What the person can change in the row, to tell whether they did. */
export function rowSnapshot(form: EntryRowForm): string {
  return JSON.stringify({
    date: form.date,
    reference: form.reference.trim(),
    payee: form.payee.trim(),
    account: form.lines === null ? form.account : "",
    project: form.lines === null ? form.project : "",
    memo: form.memo.trim(),
    amount: meant(form.amount),
    column: form.column,
    currency: form.currency,
    lines: form.lines?.map((line) => [line.account, line.description.trim(), meant(line.amount), line.project]) ?? null
  });
}
