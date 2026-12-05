"use client";

import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast/toast-context";
import { OpenAccountEarlierDocument } from "@/graphql/generated/ledger/open-account-earlier";
import { openEarlierQuestion, type LateAccount } from "@/lib/banking/open-earlier";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { GlNodeError } from "@/lib/gl-node/client";
import { sendLedgerRequests } from "@/lib/gl-node/use-ledger-query";
import type { IsoDate } from "@/lib/reports/dates";

// gl-node's answer for a date on or after the account's opening: already open early enough, not a failure.
const ALREADY_OPEN = "OPEN_NOT_EARLIER";

/**
 * Opening accounts earlier from the bank inbox (docs/parity/bank-transactions.md,
 * gl-node 0.8.0's `openAccountEarlier`): asks in a confirm dialog, then
 * opens each account named from the day given. `onChanged` reloads the
 * screen once one has opened, so its new day shows.
 */
export function useOpenEarlier(onChanged: () => void) {
  const { active } = useCompanies();
  const { toast } = useToast();

  /**
   * Resolves true when every account in `late` is open from `from` (nothing
   * to ask when there are none), so the choice or the post goes on; false
   * when the person cancels, or gl-node refuses one (said in a toast, in
   * gl-node's words, such as `CLOSED_BEFORE_OPENED`'s).
   */
  return async function openEarlier(late: readonly LateAccount[], date: IsoDate, from: IsoDate): Promise<boolean> {
    if (late.length === 0) return true;
    if (!active) return false;
    if (!(await requestConfirmation(openEarlierQuestion(late, date, from)))) return false;
    const company = active;
    let opened = false;
    try {
      for (const account of late) {
        try {
          await sendLedgerRequests(company, [{ operation: OpenAccountEarlierDocument.toString(), variables: { name: account.name, date: from } }], new AbortController().signal);
          opened = true;
        } catch (error) {
          if (!(error instanceof GlNodeError && error.code === ALREADY_OPEN)) throw error;
        }
      }
      return true;
    } catch (error) {
      toast({ variant: "error", title: connectionErrorMessage(error, company.nodeUrl) });
      return false;
    } finally {
      if (opened) onChanged();
    }
  };
}
