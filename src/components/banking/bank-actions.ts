import type { DocumentTypeDecoration } from "@graphql-typed-document-node/core";

import { requestConfirmation } from "@/components/ui/confirm-dialog";
import type { ToastContextValue } from "@/components/ui/toast/toast-context";
import {
  ConnectBankDocument,
  CreatePlaidLinkTokenDocument,
  DisconnectBankDocument,
  FetchBankTransactionsDocument,
  MapBankAccountDocument,
  RefreshBankAccountsDocument,
  UnmapBankAccountDocument,
  type ConnectBankMutation,
  type CreatePlaidLinkTokenMutation,
  type FetchBankTransactionsMutation
} from "@/graphql/generated/ledger/bank-actions";
import { bankName } from "@/lib/banking/bank-balance";
import { mappingChanges, type ConnectedBank, type MappingDraft } from "@/lib/banking/banks";
import { transactionsWord } from "@/lib/banking/inbox";
import { keepLinkSession, openPlaidLink } from "@/lib/banking/plaid-link";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { GlNodeError } from "@/lib/gl-node/client";
import { sendLedgerRequests, type LedgerCompany } from "@/lib/gl-node/use-ledger-query";

/** What a key that isn't an admin's is told when it tries to change the banks (docs/parity/banks.md). */
export const BANKS_NEED_ADMIN = "Connecting and choosing bank accounts needs an admin key.";

type Document<Result, Variables> = DocumentTypeDecoration<Result, Variables> & { toString(): string };

/** What a key that isn't an admin's is told when it presses *Update* (fetching is an admin's). */
export const UPDATE_NEEDS_ADMIN = "Update needs an admin key.";

/** What *Save* did: the message for a refused change (null when all went through), and whether an account was mapped. */
export type SavedMappings = { refused: string | null; mapped: boolean };

/**
 * The changes to a company's banks: connecting one through Plaid Link,
 * logging in to one again, refreshing its accounts, choosing them,
 * disconnecting it, and *Update*. Each says what happened in a toast, or why
 * not; every change is an admin's, so a refusal for the key says so.
 * `onChanged` reloads the screen after one goes through. Loaded after the
 * page's first paint by `useBankActions` (docs/parity/banks.md), with its
 * operations (bank-actions.graphql).
 */
export function bankActions({ active, toast, onChanged }: { active: LedgerCompany | null; toast: ToastContextValue["toast"]; onChanged: () => void }) {

  async function ask<Result, Variables extends Record<string, unknown>>(document: Document<Result, Variables>, variables: Variables): Promise<Result> {
    if (!active) throw new Error("No company is open.");
    const [answer] = await sendLedgerRequests(active, [{ operation: document.toString(), variables }], new AbortController().signal);
    return answer as Result;
  }

  function messageFor(error: unknown): string {
    if (error instanceof GlNodeError && error.kind === "forbidden") return BANKS_NEED_ADMIN;
    if (error instanceof GlNodeError) return connectionErrorMessage(error, active?.nodeUrl ?? "");
    return error instanceof Error ? error.message : "Something went wrong. Please try again.";
  }

  function failed(error: unknown) {
    toast({ variant: "error", title: messageFor(error) });
  }

  /** Hands Link's public token to gl-node; the bank connected (or logged in to again), by name and id. */
  async function connectWith(publicToken: string, again: boolean): Promise<string> {
    const { connectBank } = await ask<ConnectBankMutation, { publicToken: string }>(ConnectBankDocument, { publicToken });
    const name = connectBank.institutionName?.trim() || "Your bank";
    toast({ variant: "success", title: again ? `${name} is connected again` : `${name} connected` });
    onChanged();
    return connectBank.itemId;
  }

  /**
   * Opens Plaid Link to connect a bank, or with `bank` to log in to it
   * again. Resolves with the bank's id once connected; null when the person
   * left Link or it failed (said in a toast).
   */
  async function link(bank: ConnectedBank | null = null): Promise<string | null> {
    try {
      const { createPlaidLinkToken } = await ask<CreatePlaidLinkTokenMutation, { itemId: string | null }>(CreatePlaidLinkTokenDocument, { itemId: bank?.itemId ?? null });
      keepLinkSession({ linkToken: createPlaidLinkToken.linkToken, itemId: bank?.itemId ?? null });
      const publicToken = await openPlaidLink(createPlaidLinkToken.linkToken);
      return publicToken === null ? null : await connectWith(publicToken, bank !== null);
    } catch (error) {
      failed(error);
      return null;
    }
  }

  /** Back from a bank's own login page (OAuth): Link opened again on the kept token, then on as `link`. */
  async function finishLink(linkToken: string, again: boolean): Promise<string | null> {
    try {
      const publicToken = await openPlaidLink(linkToken, window.location.href);
      return publicToken === null ? null : await connectWith(publicToken, again);
    } catch (error) {
      failed(error);
      return null;
    }
  }

  /** Reads the bank's accounts from Plaid again; true when it went through. */
  async function refresh(bank: ConnectedBank): Promise<boolean> {
    try {
      await ask(RefreshBankAccountsDocument, { itemId: bank.itemId });
      onChanged();
      return true;
    } catch (error) {
      failed(error);
      return false;
    }
  }

  /** Asks first, then disconnects the bank. */
  async function disconnect(bank: ConnectedBank, name: string): Promise<void> {
    const confirmed = await requestConfirmation({
      title: `Disconnect ${name}?`,
      message: "Its accounts stop importing. What's in the books stays.",
      confirmLabel: "Disconnect"
    });
    if (!confirmed) return;
    try {
      await ask(DisconnectBankDocument, { itemId: bank.itemId });
      toast({ variant: "success", title: `${name} disconnected` });
      onChanged();
    } catch (error) {
      failed(error);
    }
  }

  /**
   * Sends the panel's changes, one by one, in the bank's account order.
   * `refused` is null when all went through, else the message for the
   * first refused (those before it stay done); `mapped` says whether an
   * account was mapped, whose transactions are then fetched.
   */
  async function saveMappings(bank: ConnectedBank, drafts: Readonly<Record<string, MappingDraft>>): Promise<SavedMappings> {
    const changes = mappingChanges(bank, drafts);
    let mapped = false;
    try {
      for (const change of changes) {
        if (change.kind === "map") {
          await ask(MapBankAccountDocument, { itemId: bank.itemId, accountId: change.accountId, ledgerAccount: change.ledgerAccount, importFrom: change.importFrom });
          mapped = true;
        } else await ask(UnmapBankAccountDocument, { itemId: bank.itemId, accountId: change.accountId });
      }
      return { refused: null, mapped };
    } catch (error) {
      return { refused: messageFor(error), mapped };
    } finally {
      if (changes.length > 0) onChanged();
    }
  }

  /**
   * After *Save* maps an account (docs/parity/banks.md): mapping fetches
   * nothing, so the bank's transactions are fetched here, as *Update* does
   * for this bank alone, and the screen reloads. Plaid's sandbox gives a
   * new bank's history in waves: *Update* brings the rest.
   */
  async function fetchAfterSave(bank: ConnectedBank): Promise<void> {
    const name = bankName(bank);
    try {
      const { fetchBankTransactions } = await ask<FetchBankTransactionsMutation, { itemId: string }>(FetchBankTransactionsDocument, { itemId: bank.itemId });
      const { added, stoppedBy } = fetchBankTransactions;
      if (stoppedBy) toast({ variant: "error", title: stoppedBy });
      if (added > 0) toast({ variant: "success", title: `${added} new ${transactionsWord(added)} from ${name}` });
      else if (!stoppedBy) toast({ variant: "info", title: `No transactions from ${name} yet.`, description: "Update brings them once the bank sends them." });
      onChanged();
    } catch (error) {
      failed(error);
    }
  }

  /**
   * *Update* (docs/parity/bank-transactions.md): every connected bank's new
   * posted transactions into the inbox, then the screen reloads; a toast
   * says how many came in. Here, not with posting and excluding, so the
   * inbox's code loads with the inbox.
   */
  async function update(banks: readonly ConnectedBank[]): Promise<void> {
    let added = 0;
    try {
      for (const bank of banks) {
        const { fetchBankTransactions } = await ask<FetchBankTransactionsMutation, { itemId: string }>(FetchBankTransactionsDocument, { itemId: bank.itemId });
        added += fetchBankTransactions.added;
        if (fetchBankTransactions.stoppedBy) toast({ variant: "error", title: fetchBankTransactions.stoppedBy });
      }
    } catch (error) {
      toast({ variant: "error", title: error instanceof GlNodeError && error.kind === "forbidden" ? UPDATE_NEEDS_ADMIN : messageFor(error) });
      if (added === 0) return;
    }
    onChanged();
    toast({ variant: added > 0 ? "success" : "info", title: added > 0 ? `${added} new ${transactionsWord(added)}` : "You're up to date" });
  }

  return { link, finishLink, refresh, disconnect, saveMappings, fetchAfterSave, update };
}
