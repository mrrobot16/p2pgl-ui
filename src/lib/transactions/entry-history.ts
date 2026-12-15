import type { ChangeKind, EntryHistoryQuery, EntryVersionFragment } from "@/graphql/generated/ledger/entry-history";

/** What gl-node 0.10.0 knows of an entry: its versions and who changed it (docs/parity/editing.md, part 1). */
export type EntryHistory = NonNullable<EntryHistoryQuery["entryHistory"]>;
export type EntryChange = EntryHistory["changes"][number];
export type EntryVersion = EntryVersionFragment;

/** The entry as the window shows it: as it is now, or as it was when deleted, with the delete. */
export type EntryState = { entry: EntryVersion; deletion: EntryChange | null };

/**
 * The entry an address names, whichever version's txid it holds (an old
 * link opens it as it is now); a deleted one as it was, with the delete
 * that removed it. Null when the history holds neither (it can't, as
 * gl-node gives the latest versions).
 */
export function entryState(history: EntryHistory): EntryState | null {
  if (history.currentTxid !== null) {
    const entry = history.versions.find((version) => version.txid === history.currentTxid);
    return entry ? { entry, deletion: null } : null;
  }
  const deletion = history.changes.filter((change) => change.kind === "DELETED" && change.applied).at(-1) ?? null;
  const entry = (deletion ? history.versions.find((version) => version.txid === deletion.from) : undefined) ?? history.versions.at(-1);
  return entry ? { entry, deletion } : null;
}

/** Whether it came from the bank feed: its first line is the bank's (gl-node's `bankLine`). */
export function isFromBank(entry: EntryVersion): boolean {
  return entry.postings.some((posting) => posting.bankLine);
}

// `12/09/2026, 9:15 AM`, in the person's own time zone. Newer ICU puts a
// narrow no-break space before AM and PM; the window writes a plain one.
const CHANGE_TIME = new Intl.DateTimeFormat("en-US", { month: "2-digit", day: "2-digit", year: "numeric", hour: "numeric", minute: "2-digit" });

/** When a change was made (gl-node's `at`, UTC), as the history writes it: `12/09/2026, 9:15 AM`. */
export function changeTime(at: string): string {
  return CHANGE_TIME.format(new Date(at)).replace(/ /g, " ");
}

const ACTIONS: Record<ChangeKind, string> = {
  EDITED: "Edited",
  DELETED: "Deleted",
  POSTED_AGAIN: "Posted again from Bank transactions"
};

/** ` by Ben`, or nothing when gl-node names nobody. */
function byWhom(name: string | null): string {
  return name ? ` by ${name}` : "";
}

/** Who made a change when gl-node names nobody: its `by` is null only for the node's operator key. */
export const OPERATOR = "Operator";

/** Who made a change: their name, or *Operator*. */
export function changedBy(change: Pick<EntryChange, "by" | "byName">): string {
  return change.byName ?? change.by ?? OPERATOR;
}

/** A change as the history and the deleted window write it: `Deleted by Ben, 12/09/2026, 9:15 AM`, `Edited by Operator, …`. */
export function changeText(change: EntryChange): string {
  return `${ACTIONS[change.kind]}${byWhom(changedBy(change))}, ${changeTime(change.at)}`;
}

/** Said under a change that lost to another server's (gl-node's `applied: false`). */
export const NOT_USED = "Not used: another change came later";

/** One line of the history: its words, the note for a change that lost, and the version it opens. */
export type HistoryLine = { key: string; text: string; note: string | null; txid: string };

/**
 * The history, newest first: each change, then *Entered by* for the first
 * version (gl-node has no time for that one; left out when the first
 * version is past the latest 100 it gives). *Entered* names nobody when
 * gl-node doesn't: its `enteredBy` is null for the operator key but also
 * for an entry typed into the `.bean` or written before people had keys. An edit and a posting again
 * open the version they made, a delete the version it removed.
 */
export function historyLines(history: EntryHistory): HistoryLine[] {
  const lines: HistoryLine[] = history.changes
    .map((change, index) => ({
      key: `${index}`,
      text: changeText(change),
      note: change.applied ? null : NOT_USED,
      txid: change.kind === "DELETED" || change.to === null ? change.from : change.to
    }))
    .reverse();
  const first = history.versions[0];
  if (first && first.txid === history.entryId) lines.push({ key: "entered", text: `Entered${byWhom(first.enteredByName ?? first.enteredBy)}`, note: null, txid: first.txid });
  return lines;
}
