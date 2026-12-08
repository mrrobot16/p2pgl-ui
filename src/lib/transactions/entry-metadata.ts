import type { MetadataInput, TransactionInput } from "@/graphql/generated/ledger/journal-entry";

/**
 * The keys the UI writes on an entry (its conventions, from gl-node's notes,
 * 011 unit 4): a UUID of its own, the form that wrote it, the reference
 * number typed; and on a line of a split bank transaction, its description
 * (docs/parity/entry-metadata.md).
 */
export const ENTRY_METADATA_KEYS = { id: "ui-id", type: "ui-type", reference: "ui-ref", lineMemo: "ui-memo" } as const;

/** The `ui-type` of an entry the Journal Entry form writes. */
export const JOURNAL_ENTRY_TYPE = "journal";

/** gl-node's longest metadata value. */
export const REFERENCE_MAXIMUM_LENGTH = 1000;

type Metadata = { key: string; value: string };

/** The entry's reference number (`ui-ref`), or "" without one. */
export function entryReference(metadata: readonly Metadata[] | null | undefined): string {
  return metadata?.find((entry) => entry.key === ENTRY_METADATA_KEYS.reference)?.value ?? "";
}

/** A line's own description (`ui-memo`), or "" without one. */
export function lineMemo(metadata: readonly Metadata[] | null | undefined): string {
  return metadata?.find((entry) => entry.key === ENTRY_METADATA_KEYS.lineMemo)?.value ?? "";
}

/** A journal entry's own keys but its `ui-id`. */
export function journalEntryMetadata(reference: string): MetadataInput[] {
  return entryMetadata(JOURNAL_ENTRY_TYPE, reference);
}

/** An entry's own keys but its `ui-id`: its type, and the number when one is typed (trimmed). */
export function entryMetadata(type: string, reference: string): MetadataInput[] {
  const trimmed = reference.trim();
  return [{ key: ENTRY_METADATA_KEYS.type, value: type }, ...(trimmed === "" ? [] : [{ key: ENTRY_METADATA_KEYS.reference, value: trimmed }])];
}

/** The reversal's number: the entry's with `-R` (the old app's), none without one. */
export function reversalReference(reference: string): string {
  const trimmed = reference.trim();
  return trimmed === "" ? "" : `${trimmed}-R`;
}

/**
 * The number *Save and new* offers next: one more than a whole number,
 * keeping its width (`7` → `8`, `007` → `008`, `099` → `100`), else blank.
 */
export function nextReference(saved: string): string {
  const trimmed = saved.trim();
  if (!/^\d+$/.test(trimmed)) return "";
  return (BigInt(trimmed) + BigInt(1)).toString().padStart(trimmed.length, "0");
}

/** The entry as sent, with its `ui-id` first among its keys. */
export function withEntryId(input: TransactionInput, id: string): TransactionInput {
  return { ...input, metadata: [{ key: ENTRY_METADATA_KEYS.id, value: id }, ...(input.metadata ?? [])] };
}

/** An entry about to be sent without its `ui-id`, and the `ui-id` it went with. */
export type EntryAttempt = { content: string; id: string };

/**
 * The `ui-id` for sending `input`: the last attempt's when it was this same
 * entry (a retry after no answer, which gl-node answers `alreadyExisted` if
 * the first got through), else a new one, so two different entries never
 * share one.
 */
export function attemptFor(input: TransactionInput, last: EntryAttempt | null, newId: () => string): EntryAttempt {
  const content = JSON.stringify(input);
  return last !== null && last.content === content ? last : { content, id: newId() };
}
