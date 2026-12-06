"use client";

import { useToast } from "@/components/ui/toast/toast-context";
import { RestoreBankTransactionsDocument, type RestoreBankTransactionsMutation } from "@/graphql/generated/ledger/bank-inbox";
import { PER_CALL } from "@/components/banking/use-inbox-actions";
import { restoreMessage } from "@/lib/banking/inbox";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { sendLedgerRequests } from "@/lib/gl-node/use-ledger-query";

/**
 * *Undo* on Excluded (docs/parity/bank-transactions.md, gl-node 0.7.0):
 * back to the inbox, each restored or refused on its own, up to 200 a call;
 * the old app's toast, and gl-node's words for what it refused. `onChanged`
 * reloads after something went through; `onDone` hears which transactions
 * left the Excluded list.
 */
export function useRestoreAction(onChanged: () => void, onDone: (transactionIds: string[]) => void) {
  const { active } = useCompanies();
  const { toast } = useToast();

  return async function restore(transactionIds: readonly string[]): Promise<void> {
    const restored: string[] = [];
    const refusals: string[] = [];
    try {
      if (!active) throw new Error("No company is open.");
      for (let start = 0; start < transactionIds.length; start += PER_CALL) {
        const variables = { transactionIds: transactionIds.slice(start, start + PER_CALL) };
        const [answer] = await sendLedgerRequests(active, [{ operation: RestoreBankTransactionsDocument.toString(), variables }], new AbortController().signal);
        for (const booking of (answer as RestoreBankTransactionsMutation).restoreBankTransactions) {
          if (booking.ok) restored.push(booking.transactionId);
          else refusals.push(booking.message ?? booking.code ?? "Not moved back.");
        }
      }
    } catch (error) {
      toast({ variant: "error", title: connectionErrorMessage(error, active?.nodeUrl ?? "") });
    }
    if (restored.length > 0) {
      onDone(restored);
      onChanged();
    }
    const message = restoreMessage(restored.length, refusals);
    if (message) toast(message);
  };
}
