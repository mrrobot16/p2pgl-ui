import { DeleteTransactionsDocument, type BankOutcome, type DeleteTransactionsMutation } from "@/graphql/generated/ledger/entry-history";
import { shownPath, type AccountNames } from "@/lib/accounts/account-display";
import type { LedgerAsk } from "@/lib/accounts/account-changes";
import { formatShortDate } from "@/lib/reports/dates";

// *Delete* in the transaction's window (docs/parity/editing.md, part 1).

export type Deletion = DeleteTransactionsMutation["deleteTransactions"][number];

/** The question before a delete. */
export const DELETE_QUESTION = { title: "Delete this transaction?", message: "It leaves your books and reports. Its history is kept." };

/** The toast once it's deleted, saying where an entry from the bank went (gl-node's `bankOutcome`). */
export function deletedMessage(outcome: BankOutcome | null): string {
  switch (outcome) {
    case "IN_INBOX":
      return "Transaction deleted. It's back in Pending.";
    case "EXCLUDED":
      return "Transaction deleted and excluded.";
    case "REMOVED_BY_BANK":
      return "Transaction deleted. Your bank has removed it, so it isn't in Pending.";
    case "WAITING_FOR_BANK_SERVER":
      return "Transaction deleted. It will be back in Pending once your bank's server syncs.";
    default:
      return "Transaction deleted";
  }
}

/** Said when the entry's bank isn't connected, so it can't go back to Pending (`BANK_NOT_CONNECTED`). */
export const BANK_NOT_CONNECTED = "This bank isn't connected, so it can't go back to Pending.";

/**
 * Why a delete was refused, in the window's words: `showLatest` when
 * someone changed the entry meanwhile (its button shows their version),
 * `deleted` when someone deleted it, `bankNotConnected` when only
 * *Exclude it* can work. Anything else in gl-node's words.
 */
export type DeleteRefusal = { text: string; showLatest: boolean; deleted: boolean; bankNotConnected: boolean };

export function deleteRefusal(deletion: Deletion, names: AccountNames): DeleteRefusal {
  const refusal = { showLatest: false, deleted: false, bankNotConnected: false };
  switch (deletion.code) {
    case "NOT_CURRENT":
      return deletion.currentTxid === null
        ? { ...refusal, text: "Someone deleted this transaction.", deleted: true }
        : { ...refusal, text: "Someone changed this transaction while you were editing it.", showLatest: true };
    case "BREAKS_BALANCE_ASSERTION":
      if (deletion.assertionAccount !== null && deletion.assertionDate !== null) {
        return { ...refusal, text: `This would break a balance check on ${shownPath(names, deletion.assertionAccount)} dated ${formatShortDate(deletion.assertionDate)}.` };
      }
      break;
    case "BANK_NOT_CONNECTED":
      return { ...refusal, text: BANK_NOT_CONNECTED, bankNotConnected: true };
  }
  return { ...refusal, text: deletion.message ?? deletion.code ?? "gl-node didn't delete this transaction." };
}

/** Deletes one entry (its current version), its bank transaction back to Pending or excluded. */
export async function deleteEntry(ask: LedgerAsk, txid: string, excludeFromInbox: boolean): Promise<Deletion> {
  const answer = (await ask(DeleteTransactionsDocument.toString(), { items: [{ txid, excludeFromInbox }] })) as DeleteTransactionsMutation;
  const [deletion] = answer.deleteTransactions;
  if (!deletion) throw new Error("gl-node didn't answer for this transaction.");
  return deletion;
}
