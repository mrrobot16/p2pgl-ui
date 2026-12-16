"use client";

import { ChevronDown, RefreshCw } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";

import { AccountCards } from "@/components/banking/account-cards";
import { useBankActions } from "@/components/banking/use-bank-actions";
import { useSandboxActions } from "@/components/banking/use-sandbox-actions";
import { PageHeader } from "@/components/layout/page-header";
import { QuickAdd } from "@/components/register/quick-add";
import { replaceReportQuery } from "@/components/reports/report-filters";
import { Button } from "@/components/ui/button";
import { DropdownMenu, type DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast/toast-context";
import { RetryButton } from "@/components/ui/retry-button";
import { bankName } from "@/lib/banking/bank-balance";
import { bankCards, byWaiting, cardKey, importTargets, inKeptOrder, postedBalances, waitingCounts, type BankCard, type ConnectedBank } from "@/lib/banking/banks";
import { loadBanking, type BankingData } from "@/lib/banking/inbox-load";
import { accountNames, shownName } from "@/lib/accounts/account-display";
import { savedMessage } from "@/lib/accounts/account-messages";
import type { AccountTypeKey } from "@/lib/accounts/account-types";
import { inboxCategories } from "@/lib/banking/inbox-categories";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { useAllows } from "@/lib/companies/use-key-holder";
import { GlNodeError } from "@/lib/gl-node/client";
import { useLedgerLoad, type LedgerLoad } from "@/lib/gl-node/use-ledger-load";
import { useProjectList } from "@/lib/projects/use-project-list";
import { sendLedgerRequests } from "@/lib/gl-node/use-ledger-query";
import { quickAddTypes } from "@/lib/register/entry-types";
import { todayIsoDate, type IsoDate } from "@/lib/reports/dates";
import { bankChangedText } from "@/lib/transactions/bank-change";

const PATH = "/app/banking";

// The inbox comes with the screen's request only for a key `me` says may read it.
const loadScreen: LedgerLoad<BankingData> = (send, asked) => {
  const { at, withInbox } = JSON.parse(asked) as { at: string; withInbox: boolean };
  return loadBanking(send, at, withInbox);
};

// The inbox draws only once the screen's answer is in, so its code comes
// in its own file, asked for when the page opens, alongside that answer
// (the performance skill: little JavaScript before the first paint). The
// accounts panel opens on a click, so its code waits for one.
const loadBankInbox = () => import("@/components/banking/bank-inbox").then((loaded) => loaded.BankInbox);
const BankInbox = dynamic(loadBankInbox, { ssr: false, loading: () => <Skeleton className="h-64 w-full rounded" /> });
const BankAccountsPanel = dynamic(() => import("@/components/banking/bank-accounts-panel").then((loaded) => loaded.BankAccountsPanel), { ssr: false });
const AccountPanel = dynamic(() => import("@/components/accounts/account-panel").then((loaded) => loaded.AccountPanel), { ssr: false });

/** A node that doesn't hold this company's banks refuses every bank field with PLAID_NOT_ENABLED. */
function isPlaidOff(error: unknown): boolean {
  return error instanceof GlNodeError && error.code === "PLAID_NOT_ENABLED";
}

function Notice({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)] px-6 py-8 text-base text-[var(--color-text-global)]">
      <p>{children}</p>
      {action}
    </div>
  );
}

type LinkAccountProperties = {
  /** Whether *Link account* itself shows: the key may start Plaid Link. */
  canLink: boolean;
  /** The ▾'s items, each one the key may run. */
  items: DropdownMenuItem[];
  busy: boolean;
  onLink: () => void;
};

/** QuickBooks' *Link account* split button: connects a bank; its ▾ lists what can be done with each one connected. */
function LinkAccount({ canLink, items, busy, onLink }: LinkAccountProperties) {
  const menu =
    items.length > 0 ? (
      <DropdownMenu
        align="right"
        items={items}
        trigger={(attributes) => (
          <Button {...attributes} variant="primary" aria-label="More link account options" disabled={busy} className={canLink ? "!min-w-0 !rounded-l-none border-l border-l-white/30 px-2" : "!min-w-0 px-2"}>
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      />
    ) : null;
  if (!canLink) return menu;
  return (
    <div className="flex items-center">
      <Button variant="primary" onClick={onLink} disabled={busy} className={menu ? "!rounded-r-none" : undefined}>
        Link account
      </Button>
      {menu}
    </div>
  );
}

export function BankingScreen() {
  // useSearchParams needs a boundary in a static export.
  return (
    <Suspense fallback={null}>
      <BankingContent />
    </Suspense>
  );
}

/**
 * The Bank transactions page (docs/parity/banks.md,
 * bank-transactions.md): connecting banks through Plaid Link, choosing
 * which of their accounts import to which ledger accounts, a card per
 * account chosen, and under them the bank inbox: what waits to be posted,
 * and what was. One request when it opens, with the inbox in it.
 */
function BankingContent() {
  const searchParameters = useSearchParams();
  const router = useRouter();
  const { active } = useCompanies();
  const allows = useAllows();
  const { toast } = useToast();
  const loaded = useLedgerLoad(loadScreen, JSON.stringify({ at: todayIsoDate(), withInbox: allows("bankInbox") }), { keepPrevious: true });
  const answer = { data: loaded.data?.figures ?? null, error: loaded.error, retry: loaded.retry };
  const actions = useBankActions(answer.retry);
  const sandbox = useSandboxActions(answer.retry);
  const [busy, setBusy] = useState(false);
  const [panelItemId, setPanelItemId] = useState<string | null>(null);
  // *+ Add new* from the bank panel's *Import to* or a row's *Category* (docs/parity/app-shell.md): the type to
  // open (and its detail type, else its first), the name typed in the picker, and where the new account goes.
  const [adding, setAdding] = useState<{ type: AccountTypeKey; detailType: string | null; name: string; asOf?: IsoDate; choose: (fullName: string) => void } | null>(null);
  useEffect(() => {
    void loadBankInbox();
  }, []);

  const banks = answer.data?.connectedBanks ?? [];
  const inbox = loaded.data?.inbox ?? null;
  const counts = inbox ? waitingCounts(inbox.waiting) : null;
  // The cards, most waiting first, in the order the page opened with: posting doesn't move them under the cursor.
  const [keptOrder, setKeptOrder] = useState<readonly string[] | null>(null);
  const unordered = answer.data ? bankCards(banks, postedBalances(answer.data.balanceSheet), answer.data.accounts) : [];
  if (keptOrder === null && counts !== null && unordered.length > 0) setKeptOrder(byWaiting(unordered, counts).map(cardKey));
  const cards = keptOrder === null ? byWaiting(unordered, counts) : inKeptOrder(unordered, keptOrder);
  const requested = searchParameters.get("account");
  const selected = cards.find((card) => card.ledgerAccount === requested) ?? cards[0] ?? null;
  const changedText = bankChangedText(inbox?.bankChanged ?? 0);
  // What a waiting transaction can be booked to: every open account but the selected card's own.
  const categories = inboxCategories(answer.data?.accounts ?? [], selected?.ledgerAccount ?? null);
  const panelBank = banks.find((bank) => bank.itemId === panelItemId) ?? null;
  // The selected card's ledger account and the day it opens: a booking needs it open on the transaction's date too.
  const bankAccount = selected ? (answer.data?.accounts ?? []).find((account) => account.name === selected.ledgerAccount) : undefined;
  const names = accountNames(answer.data?.accounts ?? []);
  const bankSide = bankAccount ? { name: bankAccount.name, openedOn: bankAccount.openedOn, label: shownName(names, bankAccount.name) } : null;
  const plaidOff = isPlaidOff(answer.error);
  // The projects a waiting transaction's category can be given, asked with the screen's one request.
  const projects = useProjectList(answer.data?.records ?? null);

  // One operation to the open company's ledger, refused in gl-node's words (New account, Add to chart of accounts).
  async function askLedger(operation: string, variables: Record<string, unknown>): Promise<unknown> {
    if (!active) throw new Error("No company is open.");
    const [result] = await sendLedgerRequests(active, [{ operation, variables }], new AbortController().signal);
    return result;
  }
  const describe = (error: unknown) => connectionErrorMessage(error, active?.nodeUrl ?? "");

  async function busyWhile(work: () => Promise<void>) {
    setBusy(true);
    try {
      await work();
    } finally {
      setBusy(false);
    }
  }

  const connect = () =>
    busyWhile(async () => {
      const itemId = await actions.link();
      if (itemId) setPanelItemId(itemId);
    });
  const logIn = (bank: ConnectedBank) => busyWhile(async () => void (await actions.link(bank)));
  const refresh = (bank: ConnectedBank) =>
    busyWhile(async () => {
      if (await actions.refresh(bank)) setPanelItemId(bank.itemId);
    });
  const bankOf = (card: BankCard) => banks.find((bank) => bank.itemId === card.itemId);
  const update = () => busyWhile(() => actions.update(banks));
  const connectTestBank = () =>
    busyWhile(async () => {
      const itemId = await sandbox.connectTestBank();
      if (itemId) setPanelItemId(itemId);
    });

  // Only what `me` says the key may run here (docs/parity/me.md).
  const canLink = allows("createPlaidLinkToken") && allows("connectBank");
  const canChoose = allows("mapBankAccount");
  const menuItems: DropdownMenuItem[] = [
    ...(allows("connectSandboxBank") ? [{ label: "Connect a test bank", onSelect: () => void connectTestBank() }] : []),
    ...banks.flatMap((bank) => {
      const name = bankName(bank);
      const items: Array<DropdownMenuItem | false> = [
        canLink && { label: `Log in again to ${name}`, onSelect: () => void logIn(bank) },
        allows("refreshBankAccounts") && { label: `Refresh ${name}'s accounts`, onSelect: () => void refresh(bank) },
        canChoose && { label: `Choose ${name}'s accounts`, onSelect: () => setPanelItemId(bank.itemId) },
        allows("disconnectBank") && { label: `Disconnect ${name}`, onSelect: () => void actions.disconnect(bank, name) },
        // `me` lists fireSandboxWebhook only where the node has a webhook URL (gl-node 0.7.0, docs/api-gaps.md item 16).
        allows("fireSandboxWebhook") && { label: `Send ${name} a test update`, onSelect: () => void sandbox.sendTestUpdate(bank) },
        allows("resetSandboxLogin") && { label: `Make ${name} ask to log in again`, onSelect: () => void sandbox.askForLogin(bank) }
      ];
      return items.filter((item): item is DropdownMenuItem => item !== false);
    }),
    ...(allows("updateBankWebhooks") && banks.length > 0 ? [{ label: "Send bank updates to this server", onSelect: () => void sandbox.sendUpdatesHere() }] : [])
  ];

  let body: ReactNode;
  if (plaidOff) {
    body = <Notice>Bank connections aren&apos;t set up on this node.</Notice>;
  } else if (answer.error !== null) {
    body = (
      <div role="alert" className="flex flex-col items-start gap-3 text-sm text-[var(--color-negative)]">
        {connectionErrorMessage(answer.error, active?.nodeUrl ?? "")}
        <RetryButton error={answer.error} onRetry={answer.retry} />
      </div>
    );
  } else if (answer.data === null) {
    body = (
      <div role="status" aria-label="Loading the bank accounts" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }, (unused, index) => (
          <Skeleton key={index} className="h-[124px] rounded-lg" />
        ))}
      </div>
    );
  } else if (banks.length === 0) {
    body = (
      <Notice
        action={
          canLink ? (
            <Button onClick={() => void connect()} disabled={busy}>
              Link account
            </Button>
          ) : undefined
        }
      >
        Connect your bank to bring in its transactions.
      </Notice>
    );
  } else if (selected === null) {
    body = (
      <Notice
        action={
          canChoose ? (
            <Button onClick={() => setPanelItemId(banks[0].itemId)} disabled={busy}>
              Choose accounts
            </Button>
          ) : undefined
        }
      >
        Choose which accounts to import.
      </Notice>
    );
  } else {
    body = (
      <>
        <AccountCards
          cards={cards}
          names={names}
          counts={counts}
          selected={selected}
          onSelect={(card) => replaceReportQuery(PATH, `account=${encodeURIComponent(card.ledgerAccount)}`)}
          onEdit={canChoose ? (card) => setPanelItemId(card.itemId) : undefined}
          onLogIn={
            canLink
              ? (card) => {
                  const bank = bankOf(card);
                  if (bank) void logIn(bank);
                }
              : undefined
          }
        />
        <BankInbox key={`${selected.itemId}:${selected.accountId}`} inbox={inbox} card={selected} categories={categories}
          names={names}
          bankSide={bankSide}
          projects={projects}
          onChanged={answer.retry}
          onAddCategory={allows("openAccount") ? (type, name, asOf, choose) => setAdding({ type, detailType: null, name, asOf, choose }) : undefined}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        section="Accounting"
        title="Bank transactions"
        actions={
          plaidOff ? null : (
            <div className="flex items-center gap-3">
              {/* Every bank's posted entries the bank changed or withdrew since; it opens the chosen account's (part 1b). */}
              {changedText !== null && selected !== null ? (
                <button
                  type="button"
                  onClick={() => replaceReportQuery(PATH, `account=${encodeURIComponent(selected.ledgerAccount)}&tab=posted&posted=changed`)}
                  className="mr-2 text-sm font-medium text-[var(--color-link-text)] hover:underline"
                >
                  {changedText}
                </button>
              ) : null}
              {/* The register takes open accounts only. */}
              {bankAccount?.closedOn === null && allows("appendTransaction") ? (
                <QuickAdd
                  types={quickAddTypes(bankAccount)}
                  onAdd={(type) => router.push(`/app/register?account=${encodeURIComponent(bankAccount.name)}&new=${type}`)}
                  onJournal={() => router.push("/app/journal")}
                />
              ) : null}
              {banks.length > 0 && allows("fetchBankTransactions") ? (
                <Button variant="secondary" onClick={() => void update()} disabled={busy}>
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Update
                </Button>
              ) : null}
              <LinkAccount canLink={canLink} items={menuItems} busy={busy} onLink={() => void connect()} />
            </div>
          )
        }
      />
      {body}
      {panelBank && answer.data ? (
        <BankAccountsPanel
          key={panelBank.itemId}
          bank={panelBank}
          targets={importTargets(answer.data.accounts)}
          names={names}
          onClose={() => setPanelItemId(null)}
          onSave={async (drafts) => {
            const saved = await actions.saveMappings(panelBank, drafts);
            // Mapping fetches nothing: the bank's transactions are fetched now, the page busy meanwhile.
            if (saved.mapped) void busyWhile(() => actions.fetchAfterSave(panelBank));
            return saved.refused;
          }}
          onAddAccount={allows("openAccount") ? (type, name, choose) => setAdding({ type, detailType: type === "bank" ? "Checking" : "Credit Card", name, choose }) : undefined}
          chart={allows("openAccount") ? { accounts: answer.data.accounts, ask: askLedger, describe, onOpened: answer.retry } : undefined}
        />
      ) : null}
      {adding && answer.data ? (
        <AccountPanel
          mode={{ kind: "new", type: adding.type, detailType: adding.detailType, name: adding.name, asOf: adding.asOf }}
          accounts={answer.data.accounts}
          ask={askLedger}
          describe={describe}
          onClose={() => setAdding(null)}
          onSaved={(fullName, _created, shown) => {
            adding.choose(fullName);
            setAdding(null);
            toast({ variant: "success", title: savedMessage(shown, true) });
            answer.retry();
          }}
        />
      ) : null}
    </>
  );
}
