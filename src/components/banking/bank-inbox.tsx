"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { useState } from "react";

import { PendingTable } from "@/components/banking/pending-table";
import { PostedTable } from "@/components/banking/posted-table";
import { useInboxActions, useInboxDrafts } from "@/components/banking/use-inbox-actions";
import { Button } from "@/components/ui/button";
import { FilterSelect } from "@/components/ui/filter-select";
import type { SelectOption } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import type { BankCard } from "@/lib/banking/banks";
import { DATE_FILTERS, bankPage, matching, pendingRows, postedRows, sameBankAccount, selectionSummary, type CategoryFilter, type DateFilter, type InboxEntry } from "@/lib/banking/inbox";
import { loadAccountEntries } from "@/lib/banking/inbox-load";
import { FORBIDDEN_MESSAGE, connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { useLedgerLoad, type LedgerLoad } from "@/lib/gl-node/use-ledger-load";
import { formatAmount } from "@/lib/money/format-amount";

type Tab = "pending" | "posted";

const loadPosted: LedgerLoad<Awaited<ReturnType<typeof loadAccountEntries>>> = (send, asked) => loadAccountEntries(send, asked);

function Pager({ range, page, pageCount, onPage }: { range: string; page: number; pageCount: number; onPage: (page: number) => void }) {
  return (
    <nav aria-label="Pages" className="ml-auto flex items-center gap-3 text-sm text-[var(--color-text-primary)]">
      <span>{range}</span>
      <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)} className="rounded p-1 hover:bg-[var(--color-action-passive-subtle-hover)] disabled:opacity-40">
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      </button>
      <label className="flex items-center gap-1.5">
        Page
        <input
          type="number"
          min={1}
          max={pageCount}
          value={page}
          onChange={(event) => onPage(Number(event.target.value) || 1)}
          aria-label="Page"
          className="h-8 w-12 rounded border border-[var(--color-field-border)] bg-[var(--color-input-background)] px-1.5 text-center text-[var(--color-input-text)]"
        />
        {`of ${pageCount}`}
      </label>
      <button type="button" aria-label="Next page" disabled={page >= pageCount} onClick={() => onPage(page + 1)} className="rounded p-1 hover:bg-[var(--color-action-passive-subtle-hover)] disabled:opacity-40">
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </nav>
  );
}

function PostedTab({ card, search, dateFilter, page, onPage }: { card: BankCard; search: string; dateFilter: DateFilter; page: number; onPage: (page: number) => void }) {
  const { active } = useCompanies();
  const loaded = useLedgerLoad(loadPosted, card.ledgerAccount);
  if (loaded.error !== null) {
    return (
      <p role="alert" className="py-6 text-sm text-[var(--color-negative)]">
        {connectionErrorMessage(loaded.error, active?.nodeUrl ?? "")}
      </p>
    );
  }
  if (loaded.data === null) return <Skeleton className="h-40 w-full rounded" />;
  const rows = matching(postedRows(loaded.data, card.ledgerAccount), search, dateFilter);
  const shown = bankPage(rows, page);
  return (
    <>
      {rows.length === 0 ? (
        <p className="py-6 text-sm text-[var(--color-text-primary)]">No posted transactions.</p>
      ) : (
        <>
          <div className="mb-3 flex">
            <Pager range={shown.range} page={shown.page} pageCount={shown.pageCount} onPage={onPage} />
          </div>
          <PostedTable rows={shown.rows} />
        </>
      )}
    </>
  );
}

type BankInboxProperties = {
  /** The inbox, all of it; null when the key may not see it. */
  inbox: readonly InboxEntry[] | null;
  card: BankCard;
  categories: readonly SelectOption[];
  onChanged: () => void;
};

/**
 * The bank inbox under the cards (docs/parity/bank-transactions.md): the
 * selected account's waiting transactions to post or exclude, and what was
 * posted from the feed. The Excluded tab waits for gl-node to list them.
 */
export function BankInbox({ inbox, card, categories, onChanged }: BankInboxProperties) {
  const { active } = useCompanies();
  const drafts = useInboxDrafts(active?.identifier ?? "");
  const [tab, setTab] = useState<Tab>("pending");
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  // The page goes back to the first when the tab, the account or a filter changes.
  const pagingKey = JSON.stringify([tab, card.itemId, card.accountId, search, dateFilter, categoryFilter]);
  const [paging, setPaging] = useState({ pagingKey, page: 1 });
  const page = paging.pagingKey === pagingKey ? paging.page : 1;
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Transactions gl-node has booked or excluded leave the list at once, not when the reload comes in.
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const actions = useInboxActions(onChanged, (left) => {
    drafts.forget(left);
    setGone((current) => new Set([...current, ...left]));
    setSelected((current) => new Set([...current].filter((transactionId) => !left.includes(transactionId))));
  });

  const waiting = (inbox ?? []).filter((entry) => sameBankAccount(entry, card) && !gone.has(entry.transactionId));
  const filtered = matching(pendingRows(waiting, drafts.drafts), search, dateFilter);
  const categorized = filtered.filter((row) => row.categorized).length;
  const shownRows = filtered.filter((row) => categoryFilter === "all" || (categoryFilter === "categorized") === row.categorized);
  const shown = bankPage(shownRows, page);
  const selectedEntries = waiting.filter((entry) => selected.has(entry.transactionId));
  const summary = selectedEntries.length > 0 ? selectionSummary(selectedEntries) : null;

  async function busyWhile(work: () => Promise<void>) {
    setBusy(true);
    try {
      await work();
    } finally {
      setBusy(false);
    }
  }
  const post = (entries: readonly InboxEntry[]) => busyWhile(() => actions.post(entries.map((entry) => ({ entry, draft: drafts.drafts[entry.transactionId] }))));
  const exclude = (entries: readonly InboxEntry[]) => busyWhile(() => actions.exclude(entries));

  const tabClass = (current: boolean) =>
    `h-10 px-6 text-base font-semibold ${current ? "bg-[var(--color-text-primary)] text-[var(--color-container-background-primary)]" : "text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]"}`;

  return (
    <section aria-label="Bank inbox" className="pb-24">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Bank transactions" className="inline-flex overflow-hidden rounded border border-[var(--color-text-primary)]">
          <button type="button" role="tab" aria-selected={tab === "pending"} onClick={() => setTab("pending")} className={tabClass(tab === "pending")}>
            {`Pending (${waiting.length})`}
          </button>
          <button type="button" role="tab" aria-selected={tab === "posted"} onClick={() => setTab("posted")} className={`border-l border-[var(--color-text-primary)] ${tabClass(tab === "posted")}`}>
            Posted
          </button>
        </div>
        {/* QuickBooks' link beside the tabs: the selected account's register (docs/parity/register.md). */}
        <Link href={`/app/register?account=${encodeURIComponent(card.ledgerAccount)}`} className="text-sm font-medium text-[var(--color-link-text)] hover:underline">
          Go to bank register
        </Link>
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
          <FilterSelect label="Filter by date" value={dateFilter} onChange={(value) => setDateFilter(value as DateFilter)} className="w-44">
            {DATE_FILTERS.map((filter) => (
              <option key={filter.value} value={filter.value}>
                {filter.label}
              </option>
            ))}
          </FilterSelect>
          {tab === "pending" ? (
            <FilterSelect label="Filter transactions" value={categoryFilter} onChange={(value) => setCategoryFilter(value as CategoryFilter)} className="w-56">
              <option value="all">{`All transactions (${filtered.length})`}</option>
              <option value="categorized">{`Categorized (${categorized})`}</option>
              <option value="uncategorized">{`Uncategorized (${filtered.length - categorized})`}</option>
            </FilterSelect>
          ) : null}
          {tab === "pending" && inbox !== null && shownRows.length > 0 ? <Pager range={shown.range} page={shown.page} pageCount={shown.pageCount} onPage={(next) => setPaging({ pagingKey, page: next })} /> : null}
        </div>

        {tab === "posted" ? (
          <PostedTab card={card} search={search} dateFilter={dateFilter} page={page} onPage={(next) => setPaging({ pagingKey, page: next })} />
        ) : inbox === null ? (
          <p role="alert" className="py-6 text-sm text-[var(--color-negative)]">
            {FORBIDDEN_MESSAGE}
          </p>
        ) : shownRows.length === 0 ? (
          <p className="py-6 text-sm text-[var(--color-text-primary)]">No pending transactions.</p>
        ) : (
          <div className="overflow-x-auto">
            <PendingTable
              entries={shown.rows.map((row) => row.entry)}
              drafts={drafts.drafts}
              categories={categories}
              selected={selected}
              expanded={expanded}
              busy={busy}
              bankAccountLabel={`${card.bankName} · ${card.accountLabel}`}
              onSelect={(transactionIds, checked) =>
                setSelected((current) => {
                  const next = new Set(current);
                  for (const transactionId of transactionIds) {
                    if (checked) next.add(transactionId);
                    else next.delete(transactionId);
                  }
                  return next;
                })
              }
              onExpand={setExpanded}
              onDraft={drafts.update}
              onPost={(entry) => void post([entry])}
              onExclude={(entry) => void exclude([entry])}
            />
          </div>
        )}
      </div>

      {summary && tab === "pending" ? (
        <div role="region" aria-label="Selected transactions" className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-4 bg-[var(--color-text-global)] px-6 py-3 text-sm text-[var(--color-container-background-primary)]">
          <button type="button" onClick={() => setSelected(new Set())} aria-label="Clear selection" className="rounded p-1 hover:opacity-80">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="font-semibold">
            {summary.label}
            {summary.total ? ` ${summary.total.map((amount) => formatAmount(amount)).join(", ")}` : ""}
          </span>
          <div className="ml-auto flex gap-2">
            {/* The bar takes the page's text colour as its ground: its buttons take the bar's. */}
            <button
              type="button"
              disabled={busy}
              onClick={() => void exclude(selectedEntries)}
              className="h-8 rounded-full border border-current px-4 text-sm font-semibold hover:opacity-80 disabled:opacity-50"
            >
              Exclude
            </button>
            <Button size="sm" variant="primary" disabled={busy} onClick={() => void post(selectedEntries)}>
              Post
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
