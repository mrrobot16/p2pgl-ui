import { BankEntriesBetweenDocument, type BankEntriesBetweenQuery } from "@/graphql/generated/ledger/delete-several";
import { DeleteTransactionsDocument, type BankOutcome, type DeleteTransactionsMutation } from "@/graphql/generated/ledger/entry-history";
import type { AccountNames } from "@/lib/accounts/account-display";
import type { LedgerAsk } from "@/lib/accounts/account-changes";
import type { IsoDate } from "@/lib/reports/dates";
import { DELETE_QUESTION, deletedMessage, deleteRefusal, type Deletion } from "@/lib/transactions/delete-entry";

// Deleting several at once, and *Undo* on Bank Transactions' *Posted*
// (docs/parity/editing.md, part 4): both are gl-node's `deleteTransactions`,
// each entry deleted or refused on its own.

/** gl-node deletes up to this many in one call. */
export const DELETES_PER_CALL = 100;

/** Bank entries asked for per page: gl-node's most for a journal page. */
const BANK_ENTRIES_PAGE_SIZE = 10_000;

/** A ticked entry: its current version, its date, and how a refusal names it (`01/02/2026 Shop`). */
export type TickedEntry = { txid: string; date: IsoDate; label: string };

/** One to delete: `excludeFromInbox` puts its bank transaction among the excluded, not back in Pending. */
export type DeleteItem = { txid: string; excludeFromInbox: boolean };

/** Deleting leaves the books; *Undo* is the same delete, said as a move back to Pending. */
export type SeveralKind = "delete" | "undo";

/** The question before deleting `count` of them. */
export function severalQuestion(count: number): { title: string; message: string } {
  return count === 1 ? DELETE_QUESTION : { title: `Delete ${count} transactions?`, message: "They leave your books and reports. Their history is kept." };
}

/** The ticked entries from the bank feed, and whether the bank withdrew each since (it can't go back to Pending). */
export async function bankEntriesAmong(ask: LedgerAsk, ticked: readonly TickedEntry[]): Promise<Map<string, { withdrawn: boolean }>> {
  const txids = new Set(ticked.map((entry) => entry.txid));
  const dates = ticked.map((entry) => entry.date).sort();
  const found = new Map<string, { withdrawn: boolean }>();
  for (let offset = 0; ; offset += BANK_ENTRIES_PAGE_SIZE) {
    const { journalPage } = (await ask(BankEntriesBetweenDocument.toString(), { from: dates[0], to: dates[dates.length - 1], limit: BANK_ENTRIES_PAGE_SIZE, offset })) as BankEntriesBetweenQuery;
    for (const entry of journalPage.entries) if (txids.has(entry.txid)) found.set(entry.txid, { withdrawn: entry.bankChange?.kind === "REMOVED" });
    if (journalPage.entries.length < BANK_ENTRIES_PAGE_SIZE || offset + BANK_ENTRIES_PAGE_SIZE >= journalPage.total) return found;
  }
}

/**
 * Deletes them, 100 a call, in order. A call that fails stops the rest:
 * what the calls before it answered comes back beside the error.
 */
export async function deleteSeveral(ask: LedgerAsk, items: readonly DeleteItem[]): Promise<{ deletions: Deletion[]; error: unknown }> {
  const deletions: Deletion[] = [];
  try {
    for (let start = 0; start < items.length; start += DELETES_PER_CALL) {
      const answer = (await ask(DeleteTransactionsDocument.toString(), { items: items.slice(start, start + DELETES_PER_CALL) })) as DeleteTransactionsMutation;
      deletions.push(...answer.deleteTransactions);
    }
  } catch (error) {
    return { deletions, error };
  }
  return { deletions, error: null };
}

/** Where those that aren't back in Pending went, for several at once; undefined when there's nothing to say. */
function elsewhere(deletions: readonly Deletion[]): string | undefined {
  const count = (outcome: BankOutcome) => deletions.filter((deletion) => deletion.bankOutcome === outcome).length;
  const removed = count("REMOVED_BY_BANK");
  const waiting = count("WAITING_FOR_BANK_SERVER");
  const said = [
    ...(removed > 0 ? [`Your bank has removed ${removed}, so ${removed === 1 ? "it isn't" : "they aren't"} in Pending.`] : []),
    ...(waiting > 0 ? [`${waiting} will be back in Pending once your bank's server syncs.`] : [])
  ];
  return said.length > 0 ? said.join(" ") : undefined;
}

/** Why one of several wasn't deleted; `bankNotConnected` when only *Exclude it* can work. */
export type SeveralRefusal = { txid: string; text: string; bankNotConnected: boolean };

/** What to say once they're answered: the counts, where the rest of the bank's went, and each refusal. */
export type SeveralResult = { title: string; description: string | undefined; refusals: SeveralRefusal[] };

/**
 * The words for a whole answer: *12 transactions deleted*, *Transaction
 * moved back to Pending*, or with some refused *10 deleted, 2 not deleted*
 * and why for each. One alone says where it went, as in its window.
 */
export function severalResult(kind: SeveralKind, deletions: readonly Deletion[], names: AccountNames): SeveralResult {
  const deleted = deletions.filter((deletion) => deletion.ok);
  const refusals = deletions
    .filter((deletion) => !deletion.ok)
    .map((deletion) => {
      const refusal = deleteRefusal(deletion, names);
      // Nobody was editing it here: the window's words without the rest.
      return { txid: deletion.txid, text: refusal.showLatest ? "Someone changed this transaction." : refusal.text, bankNotConnected: refusal.bankNotConnected };
    });
  // An *Undo* whose transactions all went elsewhere deleted them, and moved none back.
  const movedBack = kind === "undo" && (deleted.length === 0 || deleted.some((deletion) => deletion.bankOutcome === "IN_INBOX"));
  const moved = kind === "undo" ? deleted.filter((deletion) => deletion.bankOutcome === "IN_INBOX").length : 0;
  if (refusals.length === 0 && deleted.length === 1) {
    return { title: movedBack ? "Transaction moved back to Pending" : deletedMessage(deleted[0].bankOutcome), description: undefined, refusals };
  }
  if (refusals.length === 0) {
    return { title: movedBack ? `${moved} ${moved === 1 ? "transaction" : "transactions"} moved back to Pending` : `${deleted.length} transactions deleted`, description: elsewhere(deleted), refusals };
  }
  const done = movedBack ? (moved > 0 ? `${moved} moved back to Pending, ` : "") : deleted.length > 0 ? `${deleted.length} deleted, ` : "";
  return { title: `${done}${refusals.length} not ${movedBack ? "moved back" : "deleted"}`, description: elsewhere(deleted), refusals };
}
