import { BANKS_NEED_ADMIN } from "@/components/banking/bank-actions";
import type { ToastContextValue } from "@/components/ui/toast/toast-context";
import { ConnectSandboxBankDocument, FireSandboxWebhookDocument, ResetSandboxLoginDocument, UpdateBankWebhooksDocument, type ConnectSandboxBankMutation, type UpdateBankWebhooksMutation } from "@/graphql/generated/ledger/bank-sandbox";
import { bankName } from "@/lib/banking/bank-balance";
import type { ConnectedBank } from "@/lib/banking/banks";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { GlNodeError } from "@/lib/gl-node/client";
import { sendLedgerRequests, type LedgerCompany } from "@/lib/gl-node/use-ledger-query";

/**
 * Bank Transactions' sandbox tools and webhooks (docs/parity/me.md), for
 * `useSandboxActions`, which loads this file on first use: shown only where
 * `me` lists them, they stay out of the page's first load. Each says what
 * happened in a toast, or why not; `onChanged` reloads the screen after one
 * goes through.
 */
export function sandboxTools({ active, toast, onChanged }: { active: LedgerCompany | null; toast: ToastContextValue["toast"]; onChanged: () => void }) {

  async function ask<Result>(operation: string, variables: Record<string, unknown> = {}): Promise<Result> {
    if (!active) throw new Error("No company is open.");
    const [answer] = await sendLedgerRequests(active, [{ operation, variables }], new AbortController().signal);
    return answer as Result;
  }

  function failed(error: unknown) {
    let title = error instanceof Error ? error.message : "Something went wrong. Please try again.";
    if (error instanceof GlNodeError) title = error.kind === "forbidden" ? BANKS_NEED_ADMIN : connectionErrorMessage(error, active?.nodeUrl ?? "");
    toast({ variant: "error", title });
  }

  async function connectTestBank(): Promise<string | null> {
    try {
      const { connectSandboxBank } = await ask<ConnectSandboxBankMutation>(ConnectSandboxBankDocument.toString());
      toast({ variant: "success", title: `${connectSandboxBank.institutionName?.trim() || "The test bank"} connected` });
      onChanged();
      return connectSandboxBank.itemId;
    } catch (error) {
      failed(error);
      return null;
    }
  }

  async function sendTestUpdate(bank: ConnectedBank): Promise<void> {
    try {
      await ask(FireSandboxWebhookDocument.toString(), { itemId: bank.itemId });
      toast({ variant: "success", title: `Plaid will send ${bankName(bank)}'s update shortly` });
    } catch (error) {
      failed(error);
    }
  }

  async function askForLogin(bank: ConnectedBank): Promise<void> {
    try {
      await ask(ResetSandboxLoginDocument.toString(), { itemId: bank.itemId });
      toast({ variant: "success", title: `${bankName(bank)} will ask to log in at its next update` });
    } catch (error) {
      failed(error);
    }
  }

  async function sendUpdatesHere(): Promise<void> {
    try {
      const { updateBankWebhooks } = await ask<UpdateBankWebhooksMutation>(UpdateBankWebhooksDocument.toString());
      toast({ variant: "success", title: updateBankWebhooks === 1 ? "1 bank sends its updates here" : `${updateBankWebhooks} banks send their updates here` });
    } catch (error) {
      failed(error);
    }
  }

  return { connectTestBank, sendTestUpdate, askForLogin, sendUpdatesHere };
}
