"use client";

import { Search } from "lucide-react";
import dynamic from "next/dynamic";
import { useState, type ReactNode } from "react";

import { BAR_BUTTON, Pager, SelectionBar, withSelection } from "@/components/banking/bank-inbox-parts";
import { ExcludedTab } from "@/components/banking/excluded-tab";
import { PendingTable } from "@/components/banking/pending-table";
import { PostedTable } from "@/components/banking/posted-table";
import { useInboxActions, useInboxDrafts } from "@/components/banking/use-inbox-actions";
import { useOpenEarlier } from "@/components/banking/use-open-earlier";
import { RememberedLink } from "@/components/layout/remembered-link";
import { Button } from "@/components/ui/button";
import { FilterSelect } from "@/components/ui/filter-select";
import { Skeleton } from "@/components/ui/skeleton";
import { RetryButton } from "@/components/ui/retry-button";
import { useToast } from "@/components/ui/toast/toast-context";
import { waitingCounts, type BankCard } from "@/lib/banking/banks";
import { DATE_FILTERS, bankPage, matching, pendingRows, postedRows, sameBankAccount, spentAndReceived, type CategoryFilter, type DateFilter, type InboxEntry } from "@/lib/banking/inbox";
import type { BankingInbox } from "@/lib/banking/inbox-load";
import { loadAccountInbox, loadFeedEntries, type FeedEntry } from "@/lib/banking/inbox-pages";
import { lateAccounts, openingFrom, type BankSide, type LateAccount } from "@/lib/banking/open-earlier";
import type { AccountNames } from "@/lib/accounts/account-display";
import type { InboxCategory } from "@/lib/banking/inbox-categories";
import { FORBIDDEN_MESSAGE, connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { useAllows } from "@/lib/companies/use-key-holder";
import { replaceAddressQuery, useAddressQuery } from "@/lib/browser/address-query";
import { useLedgerLoad, type LedgerLoad } from "@/lib/gl-node/use-ledger-load";
import { choiceParameter, joinParameters, pageParameter, readChoice, readPageIndex, textParameter } from "@/lib/navigation/list-address";
import type { IsoDate } from "@/lib/reports/dates";
import { NO_POSTED_BANK_CHANGES } from "@/lib/transactions/bank-change";

// Loaded when *Split* is clicked.
const SplitWindow = dynamic(() => import("@/components/banking/split-window").then((loaded) => loaded.SplitWindow), { ssr: false });

type Tab = "pending" | "posted" | "excluded";

const PATH = "/app/banking";
const TABS: readonly Tab[] = ["pending", "posted", "excluded"];
const DATE_CHOICES: readonly DateFilter[] = DATE_FILTERS.map((choice) => choice.value);
const CATEGORY_CHOICES: readonly CategoryFilter[] = ["all", "categorized", "uncategorized"];
/** *Posted*: every entry, or only those the bank changed or withdrew since (the header's count opens it so). */
type PostedFilter = "all" | "changed";
const POSTED_CHOICES: readonly PostedFilter[] = ["all", "changed"];

/** The inbox's filters, kept in the address beside the account (docs/parity/app-shell.md, *coming back to a page as it was left*). */
type InboxFilters = { tab: Tab; search: string; dateFilter: DateFilter; categoryFilter: CategoryFilter; posted: PostedFilter; page: number };

function inboxQuery(account: string, filters: InboxFilters): string {
  return joinParameters(
    `account=${encodeURIComponent(account)}`,
    choiceParameter("tab", filters.tab, "pending"),
    textParameter("search", filters.search),
    choiceParameter("dates", filters.dateFilter, "all"),
    choiceParameter("category", filters.categoryFilter, "all"),
    choiceParameter("posted", filters.posted, "all"),
    pageParameter(filters.page - 1)
  );
}

const loadPosted: LedgerLoad<FeedEntry[]> = (send, asked) => loadFeedEntries(send, asked);
const loadAccountWaiting: LedgerLoad<InboxEntry[] | null> = (send, asked) => loadAccountInbox(send, asked);

function LoadFailed({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { active } = useCompanies();
  return (
    <div role="alert" className="flex flex-col items-start gap-3 py-6 text-sm text-[var(--color-negative)]">
      {connectionErrorMessage(error, active?.nodeUrl ?? "")}
      <RetryButton error={error} onRetry={onRetry} />
    </div>
  );
}

type PostedTabProperties = {
  card: BankCard;
  names: AccountNames;
  search: string;
  dateFilter: DateFilter;
  /** Only the entries the bank changed or withdrew since, as gl-node marks them (`bankChange`). */
  onlyChanged: boolean;
  onShowAll: () => void;
  page: number;
  onPage: (page: number) => void;
};

function PostedTab({ card, names, search, dateFilter, onlyChanged, onShowAll, page, onPage }: PostedTabProperties) {
  const loaded = useLedgerLoad(loadPosted, card.ledgerAccount);
  if (loaded.error !== null) return <LoadFailed error={loaded.error} onRetry={loaded.retry} />;
  if (loaded.data === null) return <Skeleton className="h-40 w-full rounded" />;
  const posted = postedRows(loaded.data, card.ledgerAccount);
  const rows = matching(onlyChanged ? posted.filter((row) => row.bankChange !== null) : posted, search, dateFilter);
  const shown = bankPage(rows, page);
  return (
    <>
      {onlyChanged ? (
        <p className="mb-3 flex items-center gap-3 text-sm text-[var(--color-text-primary)]">
          Only the transactions your bank changed.
          <button type="button" onClick={onShowAll} className="font-medium text-[var(--color-link-text)] hover:underline">
            Show all
          </button>
        </p>
      ) : null}
      {rows.length === 0 ? (
        <p className="py-6 text-sm text-[var(--color-text-primary)]">{onlyChanged ? NO_POSTED_BANK_CHANGES : "No posted transactions."}</p>
      ) : (
        <>
          <div className="mb-3 flex">
            <Pager range={shown.range} page={shown.page} pageCount={shown.pageCount} onPage={onPage} />
          </div>
          <PostedTable rows={shown.rows} names={names} />
        </>
      )}
    </>
  );
}

type BankInboxProperties = {
  /** The inbox as the screen's request brought it, with its counts; null when the key may not see it. */
  inbox: BankingInbox | null;
  card: BankCard;
  categories: readonly InboxCategory[];
  /** The names the accounts show, as typed. */
  names: AccountNames;
  /** The ledger account the bank account imports to and the day it opens: a booking needs it open on the transaction's date too. */
  bankSide: BankSide | null;
  onChanged: () => void;
  /**
   * *+ Add new* in a row's *Category*, for a key that may open accounts
   * (docs/parity/bank-transactions.md): opens *New account* as Expenses for
   * money out and Income for money in, with the name typed, and a balance
   * sheet account's *As of* on the bank account's oldest waiting row (or the
   * row's, if older), so it takes the whole feed; the new account comes back
   * as the row's category.
   */
  onAddCategory?: (type: "expenses" | "income", name: string, asOf: IsoDate, choose: (fullName: string) => void) => void;
};

/**
 * The bank inbox under the cards (docs/parity/bank-transactions.md): the
 * selected account's waiting transactions to post or exclude, what the
 * feed posted, and what was excluded, to put back.
 */
export function BankInbox({ inbox, card, categories, names, bankSide, onChanged, onAddCategory }: BankInboxProperties) {
  const { active } = useCompanies();
  const allows = useAllows();
  const drafts = useInboxDrafts(active?.identifier ?? "");
  const address = useAddressQuery();
  const filters: InboxFilters = {
    // *Excluded* only for a key that may see it.
    tab: readChoice(address, "tab", allows("ignoredBankTransactions") ? TABS : TABS.slice(0, 2), "pending"),
    search: address.get("search") ?? "",
    dateFilter: readChoice(address, "dates", DATE_CHOICES, "all"),
    categoryFilter: readChoice(address, "category", CATEGORY_CHOICES, "all"),
    posted: readChoice(address, "posted", POSTED_CHOICES, "all"),
    page: readPageIndex(address) + 1
  };
  const { tab, search, dateFilter, categoryFilter, posted, page } = filters;
  // A changed tab or filter goes back to the first page; another account starts fresh (the screen's card choice).
  const show = (changed: Partial<InboxFilters>) => replaceAddressQuery(PATH, inboxQuery(card.ledgerAccount, { ...filters, page: 1, ...changed }));
  // Another tab shows every posted entry again when it comes back to *Posted*.
  const setTab = (next: Tab) => show({ tab: next, posted: "all" });
  const setSearch = (next: string) => show({ search: next });
  const setDateFilter = (next: DateFilter) => show({ dateFilter: next });
  const setCategoryFilter = (next: CategoryFilter) => show({ categoryFilter: next });
  const onPage = (next: number) => show({ page: next });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [splitting, setSplitting] = useState<InboxEntry | null>(null);
  const { toast } = useToast();
  // Past the screen's first page, the account's own pages (nothing is asked when the first page was all of it).
  const ownPages = useLedgerLoad(loadAccountWaiting, JSON.stringify(inbox === null || inbox.complete ? null : { itemId: card.itemId, accountId: card.accountId }));
  // The answer the rows come from: what gl-node booked or excluded leaves the list at once, until the next answer
  // comes in without it (one moved back from Excluded then shows again).
  const source = inbox === null ? null : inbox.complete ? inbox : ownPages.data;
  const [left, setLeft] = useState<{ source: unknown; transactionIds: ReadonlySet<string> }>({ source: null, transactionIds: new Set() });
  const gone = left.source === source ? left.transactionIds : new Set<string>();
  const reload = () => {
    onChanged();
    if (inbox !== null && !inbox.complete) ownPages.retry();
  };
  const leaveList = (transactionIds: string[]) => {
    drafts.forget(transactionIds);
    setLeft((current) => ({ source, transactionIds: new Set([...(current.source === source ? current.transactionIds : []), ...transactionIds]) }));
    setSelected((current) => new Set([...current].filter((transactionId) => !transactionIds.includes(transactionId))));
  };
  const actions = useInboxActions(reload, leaveList);

  const loadedWaiting = inbox === null ? null : inbox.complete ? inbox.entries.filter((entry) => sameBankAccount(entry, card)) : ownPages.data;
  const waiting = (loadedWaiting ?? []).filter((entry) => !gone.has(entry.transactionId));
  // gl-node's count, less what left the list since it was given.
  const pendingCount = inbox === null ? 0 : Math.max(0, (waitingCounts(inbox.waiting).get(`${card.itemId}:${card.accountId}`) ?? 0) - ((loadedWaiting?.length ?? 0) - waiting.length));
  const filtered = matching(pendingRows(waiting, drafts.drafts), search, dateFilter);
  const categorized = filtered.filter((row) => row.categorized).length;
  const shownRows = filtered.filter((row) => categoryFilter === "all" || (categoryFilter === "categorized") === row.categorized);
  const shown = bankPage(shownRows, page);
  const selectedEntries = waiting.filter((entry) => selected.has(entry.transactionId));

  async function busyWhile(work: () => Promise<void>) {
    setBusy(true);
    try {
      await work();
    } finally {
      setBusy(false);
    }
  }
  // An account that opens after a row's date: a key that may open it earlier is asked first (gl-node 0.8.0).
  const canOpenEarlier = allows("openAccountEarlier");
  const openEarlier = useOpenEarlier(reload);
  const waitingDates = waiting.map((entry) => entry.date);

  /** A category chosen for a row: one that opens after the row's date is opened earlier first (the bank side too, when it opens late), or not chosen. */
  const chooseCategory = (transactionId: string, account: string) =>
    busyWhile(async () => {
      const entry = waiting.find((each) => each.transactionId === transactionId);
      const category = categories.find((each) => each.value === account) ?? null;
      if (canOpenEarlier && entry && category && category.openedOn > entry.date) {
        if (!(await openEarlier(lateAccounts(entry.date, category, bankSide), entry.date, openingFrom(entry.date, waitingDates)))) return;
      }
      drafts.update(transactionId, { account });
    });

  /** Posts rows; any account they need that opens after one of them (a kept category, the bank side) is opened earlier first. */
  const post = (entries: readonly InboxEntry[]) =>
    busyWhile(async () => {
      const rows = entries.map((entry) => ({ entry, draft: drafts.drafts[entry.transactionId] }));
      if (canOpenEarlier) {
        const late = new Map<string, LateAccount>();
        let oldest: string | null = null;
        for (const { entry, draft } of rows) {
          if (!draft?.account) continue;
          const needed = lateAccounts(entry.date, categories.find((each) => each.value === draft.account) ?? null, bankSide);
          for (const account of needed) late.set(account.name, account);
          if (needed.length > 0 && (oldest === null || entry.date < oldest)) oldest = entry.date;
        }
        if (oldest !== null && !(await openEarlier([...late.values()], oldest, openingFrom(oldest, waitingDates)))) return;
      }
      await actions.post(rows, categories, bankSide);
    });
  const exclude = (entries: readonly InboxEntry[]) => busyWhile(() => actions.exclude(entries));

  const bankAccountLabel = `${card.bankName} · ${card.accountLabel}`;
  const addCategory = onAddCategory
    ? (entry: InboxEntry, name: string, choose: (fullName: string) => void) => onAddCategory(spentAndReceived(entry.amount).spent ? "expenses" : "income", name, openingFrom(entry.date, waitingDates), choose)
    : undefined;

  const tabClass = (current: boolean) =>
    `h-10 px-6 text-base font-semibold ${current ? "bg-[var(--color-text-primary)] text-[var(--color-container-background-primary)]" : "text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]"}`;
  const tabs: { value: Tab; label: string }[] = [
    { value: "pending", label: `Pending (${pendingCount})` },
    { value: "posted", label: "Posted" },
    // QuickBooks' third tab, for a key `me` lets read what was excluded.
    ...(allows("ignoredBankTransactions") ? [{ value: "excluded" as const, label: "Excluded" }] : [])
  ];

  let content: ReactNode;
  if (tab === "posted") {
    content = <PostedTab card={card} names={names} search={search} dateFilter={dateFilter} onlyChanged={posted === "changed"} onShowAll={() => show({ posted: "all" })} page={page} onPage={onPage} />;
  } else if (tab === "excluded") {
    content = <ExcludedTab card={card} search={search} page={page} onPage={onPage} canUndo={allows("restoreBankTransactions")} onChanged={reload} />;
  } else if (inbox === null) {
    content = (
      <p role="alert" className="py-6 text-sm text-[var(--color-negative)]">
        {FORBIDDEN_MESSAGE}
      </p>
    );
  } else if (loadedWaiting === null) {
    content = ownPages.error !== null ? <LoadFailed error={ownPages.error} onRetry={ownPages.retry} /> : <Skeleton className="h-40 w-full rounded" />;
  } else if (shownRows.length === 0) {
    content = <p className="py-6 text-sm text-[var(--color-text-primary)]">No pending transactions.</p>;
  } else {
    content = (
      <div className="overflow-x-auto">
        <PendingTable
          entries={shown.rows.map((row) => row.entry)}
          drafts={drafts.drafts}
          categories={categories}
          canOpenEarlier={canOpenEarlier}
          selected={selected}
          expanded={expanded}
          busy={busy}
          bankAccountLabel={bankAccountLabel}
          onSelect={(transactionIds, checked) => setSelected((current) => withSelection(current, transactionIds, checked))}
          onExpand={setExpanded}
          onAddCategory={addCategory ? (entry, name) => addCategory(entry, name, (account) => drafts.update(entry.transactionId, { account })) : undefined}
          onDraft={(transactionId, patch) => (patch.account === undefined ? drafts.update(transactionId, patch) : void chooseCategory(transactionId, patch.account))}
          onPost={(entry) => void post([entry])}
          onSplit={setSplitting}
          onExclude={(entry) => void exclude([entry])}
        />
      </div>
    );
  }

  return (
    <section aria-label="Bank inbox" className="pb-24">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Bank transactions" className="inline-flex overflow-hidden rounded border border-[var(--color-text-primary)]">
          {tabs.map(({ value, label }, index) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              onClick={() => setTab(value)}
              className={`${index > 0 ? "border-l border-[var(--color-text-primary)] " : ""}${tabClass(tab === value)}`}
            >
              {label}
            </button>
          ))}
        </div>
        {/* QuickBooks' link beside the tabs: the selected account's register (docs/parity/register.md). */}
        <RememberedLink href={`/app/register?account=${encodeURIComponent(card.ledgerAccount)}`} className="text-sm font-medium text-[var(--color-link-text)] hover:underline">
          Go to bank register
        </RememberedLink>
      </div>

      <div className="rounded border border-[var(--color-divider-tertiary)] p-4">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="relative w-[320px] max-w-full">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-icon-secondary)]" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search"
              aria-label="Search by description or payee"
              className="h-9 w-full rounded border border-[var(--color-field-border)] bg-[var(--color-input-background)] pl-9 pr-3 text-sm text-[var(--color-input-text)] placeholder:text-[var(--color-text-disabled)]"
            />
          </div>
          {/* Excluded has the search only (the old app's and QuickBooks'). */}
          {tab !== "excluded" ? (
            <FilterSelect label="Filter by date" value={dateFilter} onChange={(value) => setDateFilter(value as DateFilter)} className="w-44">
              {DATE_FILTERS.map((filter) => (
                <option key={filter.value} value={filter.value}>
                  {filter.label}
                </option>
              ))}
            </FilterSelect>
          ) : null}
          {tab === "pending" ? (
            <FilterSelect label="Filter transactions" value={categoryFilter} onChange={(value) => setCategoryFilter(value as CategoryFilter)} className="w-56">
              <option value="all">{`All transactions (${filtered.length})`}</option>
              <option value="categorized">{`Categorized (${categorized})`}</option>
              <option value="uncategorized">{`Uncategorized (${filtered.length - categorized})`}</option>
            </FilterSelect>
          ) : null}
          {tab === "pending" && loadedWaiting !== null && shownRows.length > 0 ? <Pager range={shown.range} page={shown.page} pageCount={shown.pageCount} onPage={onPage} /> : null}
        </div>
        {content}
      </div>

      {tab === "pending" ? (
        <SelectionBar entries={selectedEntries} onClear={() => setSelected(new Set())}>
          <button type="button" disabled={busy} onClick={() => void exclude(selectedEntries)} className={BAR_BUTTON}>
            Exclude
          </button>
          <Button size="sm" variant="primary" disabled={busy} onClick={() => void post(selectedEntries)}>
            Post
          </Button>
        </SelectionBar>
      ) : null}

      {splitting ? (
        <SplitWindow
          key={splitting.transactionId}
          entry={splitting}
          draft={drafts.drafts[splitting.transactionId]}
          bankAccountLabel={bankAccountLabel}
          categories={categories}
          bankSide={bankSide}
          canOpenEarlier={canOpenEarlier}
          openEarlier={openEarlier}
          waitingDates={waitingDates}
          onAddCategory={addCategory ? (name, choose) => addCategory(splitting, name, choose) : undefined}
          onClose={() => setSplitting(null)}
          onPosted={() => {
            setSplitting(null);
            leaveList([splitting.transactionId]);
            reload();
            toast({ variant: "success", title: "Transaction posted" });
          }}
        />
      ) : null}
    </section>
  );
}
