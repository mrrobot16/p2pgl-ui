"use client";

import { ChevronDown, ChevronUp, CreditCard, Landmark, Pencil, RefreshCw, Search } from "lucide-react";
import { useRef, useState } from "react";

import { useDismiss } from "@/hooks/use-dismiss";
import { Tooltip } from "@/components/ui/tooltip";
import { balanceReadText } from "@/lib/banking/bank-balance";
import type { BankCard } from "@/lib/banking/banks";
import { countText } from "@/lib/banking/inbox";
import { formatAmount } from "@/lib/money/format-amount";
import { formatShortDate, isoDateOf } from "@/lib/reports/dates";
import { nameMatches, shownName, type AccountNames } from "@/lib/accounts/account-display";
import { accountTitle } from "@/lib/transactions/transaction-rows";

/** Cards in the first row; the rest wait behind *Show all N accounts* (the old app's). */
const CARDS_COLLAPSED_COUNT = 3;

function AccountIcon({ card, size }: { card: BankCard; size: "sm" | "lg" }) {
  const Icon = card.credit ? CreditCard : Landmark;
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full bg-[var(--color-ui-primary)] text-white ${size === "lg" ? "h-12 w-12" : "h-9 w-9"}`}>
      <Icon className={size === "lg" ? "h-5 w-5" : "h-4 w-4"} aria-hidden="true" />
    </span>
  );
}

function postedText(card: BankCard): string {
  if (card.posted.length === 0) return card.zeroCurrency ? formatAmount({ number: "0", currency: card.zeroCurrency }) : "0.00";
  return card.posted.map((amount) => formatAmount(amount)).join(", ");
}

/** When the bank last synced, as the card's date: the local day of gl-node's UTC time. */
function syncedOn(lastSyncedAt: string | null): string | null {
  if (lastSyncedAt === null) return null;
  const moment = new Date(lastSyncedAt);
  return Number.isNaN(moment.getTime()) ? null : formatShortDate(isoDateOf(moment));
}

/** The bank's own balance, leading the card (QuickBooks' *Bank: $47.40*); hovering or focusing it says when gl-node read it. */
function BankBalance({ card }: { card: BankCard }) {
  if (card.bankBalance === null) return null;
  const figure = <span className="text-2xl font-semibold leading-[30px] text-[var(--color-text-global)]">{`Bank: ${formatAmount(card.bankBalance)}`}</span>;
  const readText = balanceReadText(card.balanceReadAt, card.bankName);
  if (readText === null) return figure;
  return (
    <Tooltip label={readText} side="bottom">
      {/* Focusable, so the keyboard reaches the time too. */}
      <span tabIndex={0} className="rounded outline-offset-2">
        {figure}
      </span>
    </Tooltip>
  );
}

type AccountCardsProperties = {
  cards: readonly BankCard[];
  /** Waiting transactions per bank account (`itemId:accountId`); null when the key may not see the inbox. */
  counts: ReadonlyMap<string, number> | null;
  selected: BankCard;
  onSelect: (card: BankCard) => void;
  /** Opens the bank's accounts panel. */
  /** None for a key that may not choose accounts: no pencil. */
  onEdit?: (card: BankCard) => void;
  /** Opens Plaid Link to log in to the card's bank again. */
  /** None for a key that may not log in to a bank: the notice without its button. */
  onLogIn?: (card: BankCard) => void;
  /** The names accounts show (docs/parity/chart-of-accounts.md, *Names shown*): a card shows its account's own, the Beancount name in its title. */
  names: AccountNames;
};

/**
 * The page's top, as the old app's: the account selector (its menu
 * searches, and hides or shows the cards), then a card per account,
 * three to a row, the selected one in green. A bank that needs its
 * owner to log in again says so on its cards.
 */
export function AccountCards({ cards, counts, selected, onSelect, onEdit, onLogIn, names }: AccountCardsProperties) {
  const countOf = (card: BankCard) => counts?.get(`${card.itemId}:${card.accountId}`) ?? 0;
  const [menuOpen, setMenuOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [showCards, setShowCards] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  useDismiss(menu, menuOpen, () => setMenuOpen(false));

  const wanted = search.trim().toLowerCase();
  const matching = cards.filter((card) => nameMatches(names, card.ledgerAccount, wanted) || card.accountLabel.toLowerCase().includes(wanted));
  const firstRow = cards.slice(0, CARDS_COLLAPSED_COUNT);
  const shown = expanded ? cards : firstRow.some((card) => card === selected) ? firstRow : [...firstRow.slice(0, CARDS_COLLAPSED_COUNT - 1), selected];

  function choose(card: BankCard) {
    onSelect(card);
    setMenuOpen(false);
    setSearch("");
  }

  return (
    <>
      <div className="mb-7 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="relative" ref={menu}>
          <button
            type="button"
            onClick={() => setMenuOpen((current) => !current)}
            aria-expanded={menuOpen}
            aria-haspopup="dialog"
            className="flex items-center gap-2.5 rounded-lg px-1 text-xl font-semibold leading-[30px] text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]"
          >
            <AccountIcon card={selected} size="sm" />
            <span title={selected.ledgerAccount}>{shownName(names, selected.ledgerAccount)}</span>
            {menuOpen ? <ChevronUp className="h-4 w-4 text-[var(--color-icon-secondary)]" aria-hidden="true" /> : <ChevronDown className="h-4 w-4 text-[var(--color-icon-secondary)]" aria-hidden="true" />}
          </button>
          {menuOpen ? (
            <div role="dialog" aria-label="Bank accounts" className="absolute left-0 top-full z-20 mt-2 w-[460px] max-w-[90vw] rounded-md border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-3 shadow-lg">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-icon-secondary)]" aria-hidden="true" />
                <input
                  // The menu opens to search, as the old app's.
                   
                  autoFocus
                  type="text"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search by account name"
                  aria-label="Search by account name"
                  className="h-10 w-full rounded-md border-2 border-[var(--override-focus)] bg-[var(--color-input-background)] pl-9 pr-3 text-sm text-[var(--color-input-text)] outline-none placeholder:text-[var(--color-text-disabled)]"
                />
              </div>
              <div className="mt-2 px-1 text-sm font-medium">
                <button type="button" onClick={() => setShowCards((current) => !current)} className="text-[var(--color-link-text)] hover:underline">
                  {showCards ? "Hide account cards" : "Show account cards"}
                </button>
              </div>
              <ul className="mt-2 max-h-96 overflow-y-auto">
                {matching.length === 0 ? (
                  <li className="px-1 py-3 text-sm text-[var(--color-text-disabled)]">{`No accounts match "${search}".`}</li>
                ) : (
                  matching.map((card) => (
                    <li key={`${card.itemId}:${card.accountId}`}>
                      <button
                        type="button"
                        onClick={() => choose(card)}
                        aria-current={card === selected ? "true" : undefined}
                        className={`flex w-full items-start gap-3 rounded-md px-3 py-3 text-left hover:bg-[var(--color-action-passive-subtle-hover)] ${card === selected ? "bg-[var(--color-container-background-accent)]" : ""}`}
                      >
                        <AccountIcon card={card} size="lg" />
                        <span className="min-w-0 flex-1 text-sm text-[var(--color-text-global)]">
                          <span className="block truncate font-semibold">{accountTitle(card.ledgerAccount, names)}</span>
                          <span className="mt-0.5 block truncate text-[var(--color-text-primary)]">{`${card.bankName} · ${card.accountLabel}`}</span>
                          {counts ? <span className="mt-0.5 block">{`${countText(countOf(card))} ${countOf(card) === 1 ? "Transaction" : "Transactions"}`}</span> : null}
                        </span>
                      </button>
                    </li>
                  ))
                )}
              </ul>
            </div>
          ) : null}
        </div>
        {showCards && cards.length > CARDS_COLLAPSED_COUNT ? (
          <button type="button" onClick={() => setExpanded((current) => !current)} aria-expanded={expanded} className="ml-auto flex items-center gap-1 text-sm font-medium text-[var(--color-link-text)] hover:underline">
            {expanded ? "Show fewer accounts" : `Show all ${cards.length} accounts`}
            {expanded ? <ChevronUp className="h-4 w-4" aria-hidden="true" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />}
          </button>
        ) : null}
      </div>

      {showCards ? (
        <ul className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {shown.map((card) => {
            const isSelected = card === selected;
            const synced = syncedOn(card.lastSyncedAt);
            return (
              <li
                key={`${card.itemId}:${card.accountId}`}
                aria-label={accountTitle(card.ledgerAccount, names)}
                className={`rounded-lg bg-[var(--color-container-background-primary)] ${isSelected ? "border-2 border-[var(--color-ui-primary)]" : "border border-[var(--color-divider-tertiary)] hover:border-[var(--color-icon-secondary)]"}`}
              >
                <button type="button" onClick={() => onSelect(card)} aria-pressed={isSelected} className="block w-full px-4 pb-1 pt-3 text-left">
                  <span className="flex items-center justify-between gap-3">
                    <span className="truncate text-sm leading-[21px] text-[var(--color-text-primary)]" title={card.ledgerAccount}>
                      {shownName(names, card.ledgerAccount)}
                    </span>
                    {counts ? (
                      <span aria-label={`${countOf(card)} waiting`} className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-[var(--color-icon-secondary)] px-1.5 text-xs font-semibold text-white">
                        {countText(countOf(card))}
                      </span>
                    ) : null}
                  </span>
                  <span className="block truncate text-xs text-[var(--color-icon-secondary)]">{`${card.bankName} · ${card.accountLabel}`}</span>
                </button>
                <div className="flex items-center justify-between gap-3 px-4">
                  {card.bankBalance ? <BankBalance card={card} /> : <p className="text-sm leading-[21px] text-[var(--color-text-primary)]">{`Posted: ${postedText(card)}`}</p>}
                  {onEdit ? (
                    <button type="button" onClick={() => onEdit(card)} aria-label={`Edit ${shownName(names, card.ledgerAccount)}`} className="text-[var(--color-icon-secondary)] hover:text-[var(--color-text-global)]">
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
                {/* With the bank's balance leading, Posted sits below it with the last sync beside it (QuickBooks', the old app's). */}
                {card.bankBalance || synced ? (
                  <div className={`flex items-center gap-3 px-4 pt-1 text-[var(--color-text-primary)] ${card.bankBalance ? "justify-between" : "justify-end"}`}>
                    {card.bankBalance ? <p className="text-sm leading-[21px]">{`Posted: ${postedText(card)}`}</p> : null}
                    {synced ? (
                      <span className="flex items-center gap-1.5 text-xs" title="Last synced">
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        {synced}
                      </span>
                    ) : null}
                  </div>
                ) : null}
                <div className="pb-3" aria-hidden="true" />
                {card.needsLogin ? (
                  // Rounded itself, not clipped by the card: the bank balance's hover reaches past the card.
                  <div className="flex items-center justify-between gap-3 rounded-b-[7px] border-t border-[var(--color-divider-tertiary)] bg-[var(--color-warning-bg)] px-4 py-2 text-xs text-[var(--color-warning-text)]">
                    <span>{`${card.bankName} needs you to log in again`}</span>
                    {onLogIn ? (
                      <button type="button" onClick={() => onLogIn(card)} className="shrink-0 font-semibold underline">
                        Log in again
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </>
  );
}
