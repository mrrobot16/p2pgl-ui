"use client";

import { ChevronDown } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";

import { AccountCards } from "@/components/banking/account-cards";
import { BankAccountsPanel } from "@/components/banking/bank-accounts-panel";
import { useBankActions } from "@/components/banking/use-bank-actions";
import { PageHeader } from "@/components/layout/page-header";
import { replaceReportQuery } from "@/components/reports/report-filters";
import { Button } from "@/components/ui/button";
import { DropdownMenu, type DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { BankingDocument } from "@/graphql/generated/ledger";
import { bankCards, bankName, importTargets, postedBalances, type BankCard, type ConnectedBank } from "@/lib/banking/banks";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { GlNodeError } from "@/lib/gl-node/client";
import { useLedgerQuery } from "@/lib/gl-node/use-ledger-query";
import { todayIsoDate } from "@/lib/reports/dates";

const PATH = "/app/banking";

/** A node that doesn't hold this company's banks refuses every bank field so. */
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
  banks: readonly ConnectedBank[];
  busy: boolean;
  onLink: () => void;
  onLogIn: (bank: ConnectedBank) => void;
  onRefresh: (bank: ConnectedBank) => void;
  onChoose: (bank: ConnectedBank) => void;
  onDisconnect: (bank: ConnectedBank) => void;
};

/** QuickBooks' *Link account* split button: connects a bank; its ▾ lists what can be done with each one connected. */
function LinkAccount({ banks, busy, onLink, onLogIn, onRefresh, onChoose, onDisconnect }: LinkAccountProperties) {
  const items: DropdownMenuItem[] = banks.flatMap((bank) => {
    const name = bankName(bank);
    return [
      { label: `Log in again to ${name}`, onSelect: () => onLogIn(bank) },
      { label: `Refresh ${name}'s accounts`, onSelect: () => onRefresh(bank) },
      { label: `Choose ${name}'s accounts`, onSelect: () => onChoose(bank) },
      { label: `Disconnect ${name}`, onSelect: () => onDisconnect(bank) }
    ];
  });
  return (
    <div className="flex items-center">
      <Button variant="primary" onClick={onLink} disabled={busy} className={banks.length > 0 ? "!rounded-r-none" : undefined}>
        Link account
      </Button>
      {banks.length > 0 ? (
        <DropdownMenu
          align="right"
          items={items}
          trigger={(attributes) => (
            <Button {...attributes} variant="primary" aria-label="More link account options" disabled={busy} className="!min-w-0 !rounded-l-none border-l border-l-white/30 px-2">
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
        />
      ) : null}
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
 * The Bank transactions page's frame (docs/parity/banks.md): connecting
 * banks through Plaid Link, choosing which of their accounts import to
 * which ledger accounts, and a card per account chosen. The inbox comes
 * below the cards with step 7.
 */
function BankingContent() {
  const searchParameters = useSearchParams();
  const { active } = useCompanies();
  const answer = useLedgerQuery(BankingDocument, { at: todayIsoDate() });
  const actions = useBankActions(answer.retry);
  const [busy, setBusy] = useState(false);
  const [panelItemId, setPanelItemId] = useState<string | null>(null);

  const banks = answer.data?.connectedBanks ?? [];
  const cards = answer.data ? bankCards(banks, postedBalances(answer.data.balanceSheet), answer.data.accounts) : [];
  const requested = searchParameters.get("account");
  const selected = cards.find((card) => card.ledgerAccount === requested) ?? cards[0] ?? null;
  const panelBank = banks.find((bank) => bank.itemId === panelItemId) ?? null;
  const plaidOff = isPlaidOff(answer.error);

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

  let body: ReactNode;
  if (plaidOff) {
    body = <Notice>Bank connections aren&apos;t set up on this node.</Notice>;
  } else if (answer.error !== null) {
    body = (
      <div role="alert" className="flex flex-col items-start gap-3 text-sm text-[var(--color-negative)]">
        {connectionErrorMessage(answer.error, active?.nodeUrl ?? "")}
        <Button size="sm" onClick={answer.retry}>
          Try again
        </Button>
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
          <Button onClick={() => void connect()} disabled={busy}>
            Link account
          </Button>
        }
      >
        Connect your bank to bring in its transactions.
      </Notice>
    );
  } else if (selected === null) {
    body = (
      <Notice
        action={
          <Button onClick={() => setPanelItemId(banks[0].itemId)} disabled={busy}>
            Choose accounts
          </Button>
        }
      >
        Choose which accounts to import
      </Notice>
    );
  } else {
    body = (
      <AccountCards
        cards={cards}
        selected={selected}
        onSelect={(card) => replaceReportQuery(PATH, `account=${encodeURIComponent(card.ledgerAccount)}`)}
        onEdit={(card) => setPanelItemId(card.itemId)}
        onLogIn={(card) => {
          const bank = bankOf(card);
          if (bank) void logIn(bank);
        }}
      />
    );
  }

  return (
    <>
      <PageHeader
        section="Accounting"
        title="Bank transactions"
        actions={
          plaidOff ? null : (
            <LinkAccount
              banks={banks}
              busy={busy}
              onLink={() => void connect()}
              onLogIn={(bank) => void logIn(bank)}
              onRefresh={(bank) => void refresh(bank)}
              onChoose={(bank) => setPanelItemId(bank.itemId)}
              onDisconnect={(bank) => void actions.disconnect(bank, bankName(bank))}
            />
          )
        }
      />
      {body}
      {panelBank && answer.data ? (
        <BankAccountsPanel key={panelBank.itemId} bank={panelBank} targets={importTargets(answer.data.accounts)} onClose={() => setPanelItemId(null)} onSave={(drafts) => actions.saveMappings(panelBank, drafts)} />
      ) : null}
    </>
  );
}
