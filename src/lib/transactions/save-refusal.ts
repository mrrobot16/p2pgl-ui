import { shownPath, type AccountNames } from "@/lib/accounts/account-display";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { GlNodeError } from "@/lib/gl-node/client";
import { formatShortDate } from "@/lib/reports/dates";

// Why a save from the Journal Entry form was refused (docs/parity/editing.md, *When a change is refused*).

export const CHANGED_MEANWHILE = "Someone changed this transaction while you were editing it.";
export const DELETED_MEANWHILE = "Someone deleted this transaction.";
export const TOTAL_PRICE_REFUSAL = "A line with a total price can't change. To change it, delete the transaction and enter it again.";
export const ENTRY_DELETED_REFUSAL = "This transaction was deleted while it was being saved, so it wasn't saved.";

/** What the form says, and the entry's current version when *Show the latest* can load it (someone changed it meanwhile). */
export type SaveRefusal = { text: string; latestTxid: string | null };

/** The refusal's words; anything without its own in gl-node's (what was typed stays either way). */
export function saveRefusal(error: unknown, names: AccountNames, nodeUrl: string): SaveRefusal {
  const plain = { text: connectionErrorMessage(error, nodeUrl), latestTxid: null };
  if (!(error instanceof GlNodeError) || error.kind !== "graphql") return plain;
  switch (error.code) {
    case "NOT_CURRENT": {
      const current = error.details.currentTxid;
      if (current === null) return { text: DELETED_MEANWHILE, latestTxid: null };
      return current === undefined ? plain : { text: CHANGED_MEANWHILE, latestTxid: current };
    }
    case "BREAKS_BALANCE_ASSERTION": {
      const { assertionAccount: account, assertionDate: date } = error.details;
      return account && date ? { text: `This would break a balance check on ${shownPath(names, account)} dated ${formatShortDate(date)}.`, latestTxid: null } : plain;
    }
    case "TOTAL_PRICE":
      return { text: TOTAL_PRICE_REFUSAL, latestTxid: null };
    case "ENTRY_DELETED":
      return { text: ENTRY_DELETED_REFUSAL, latestTxid: null };
    default:
      return plain;
  }
}
