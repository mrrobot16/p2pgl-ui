"use client";

import { ChevronDown, Search } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";

import { PageHeader } from "@/components/layout/page-header";
import { FilterSelect, PeriodFilters, replaceReportQuery } from "@/components/reports/report-filters";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { InputField } from "@/components/ui/input-field";
import { COLUMN_LINES, useColumnResize } from "@/components/ui/column-resize";
import { Skeleton } from "@/components/ui/skeleton";
import { RetryButton } from "@/components/ui/retry-button";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useAddressQuery } from "@/lib/browser/address-query";
import { useCompanies } from "@/lib/companies/use-companies";
import { useLedgerLoad, type LedgerLoad } from "@/lib/gl-node/use-ledger-load";
import { formatAmount } from "@/lib/money/format-amount";
import { choiceParameter, joinParameters, pageParameter, readChoice, readPageIndex, textParameter } from "@/lib/navigation/list-address";
import { formatShortDate } from "@/lib/reports/dates";
import { useAllows } from "@/lib/companies/use-key-holder";
import { EARLIEST_DATE, LATEST_DATE, TRANSACTION_PERIOD_CHOICES, periodQuery, readPeriodFilter } from "@/lib/reports/report-period";
import { NO_BANK_CHANGES } from "@/lib/transactions/bank-change";
import { entryReference } from "@/lib/transactions/entry-metadata";
import { NO_NAMES, type AccountNames } from "@/lib/accounts/account-display";
import { loadAccountNames, loadJournalRange, loadListPage, type JournalListPage, type JournalRange, type ListPageAsked } from "@/lib/transactions/journal-range";
import { ROWS_PER_PAGE, accountTitle, entryAmount, filterEntries, listPage, needsReview, pageOf, type TransactionEntry } from "@/lib/transactions/transaction-rows";

// The window opens on a click or from the address, so its code (the history, Delete) waits for one (the performance skill).
const TransactionDialog = dynamic(() => import("@/components/transactions/transaction-dialog").then((loaded) => loaded.TransactionDialog), { ssr: false });

const PATH = "/app/transactions";
/** *All transactions* ▾: every one, or those the bank changed or withdrew since they were posted (docs/parity/editing.md, part 1b). */
type ShowChoice = "all" | "changed";
const SHOW_OPTIONS: readonly { value: ShowChoice; label: string }[] = [
  { value: "all", label: "All transactions" },
  { value: "changed", label: "Changed by bank" }
];
const SHOW_CHOICES: readonly ShowChoice[] = SHOW_OPTIONS.map((option) => option.value);
const ACCOUNT_LINES = 3;
const SKELETON_ROWS = 8;
const HEADER_CELL = "relative h-12 overflow-hidden text-ellipsis whitespace-nowrap px-[10px] py-0 text-left text-[15px] font-semibold";
const CELL = "px-[10px] py-2 align-top text-sm leading-[21px]";

// Each load is asked with `null` while the other is the one in use, and then asks nothing.
const loadRange: LedgerLoad<{ entries: TransactionEntry[]; names: AccountNames } | null> = async (send, asked) => {
  const range = JSON.parse(asked) as JournalRange | null;
  if (range === null) return null;
  const [entries, names] = await Promise.all([loadJournalRange(send, range), loadAccountNames(send)]);
  return { entries, names };
};
const loadPage: LedgerLoad<JournalListPage | null> = async (send, asked) => {
  const page = JSON.parse(asked) as ListPageAsked | null;
  return page === null ? null : loadListPage(send, page, ROWS_PER_PAGE);
};

function EntryRow({ entry, names, onOpen }: { entry: TransactionEntry; names: AccountNames; onOpen: () => void }) {
  const accounts = entry.postings.map((posting) => accountTitle(posting.account, names));
  const date = formatShortDate(entry.date);
  const reference = entryReference(entry.metadata);
  return (
    <tr onClick={onOpen} className="cursor-pointer border-t border-[var(--color-table-divider)] hover:bg-[var(--color-table-row-hover)]">
      <td className={`${CELL} whitespace-nowrap`}>
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onOpen();
          }}
          aria-label={`${date}: open this transaction`}
          className="text-[var(--color-link-text)] hover:underline"
        >
          {date}
        </button>
      </td>
      <td className={`${CELL} truncate text-[var(--color-text-global)]`} title={reference || undefined}>
        {reference}
      </td>
      <td className={`${CELL} text-[var(--color-text-global)]`}>{entry.payee}</td>
      <td className={`${CELL} text-[var(--color-text-primary)]`}>
        {entry.narration}
        {needsReview(entry) ? (
          <Badge variant="warning" size="sm" className="ml-2">
            Needs review
          </Badge>
        ) : null}
      </td>
      <td className={`${CELL} text-[var(--color-text-primary)]`}>
        {accounts.slice(0, ACCOUNT_LINES).map((account, index) => (
          <span key={index} className="block truncate" title={account}>
            {account}
          </span>
        ))}
        {accounts.length > ACCOUNT_LINES ? <span className="block text-[var(--color-icon-secondary)]">{`+${accounts.length - ACCOUNT_LINES} more`}</span> : null}
      </td>
      <td className={`${CELL} text-right tabular-nums text-[var(--color-text-global)]`}>
        {entryAmount(entry).map((amount) => (
          <span key={amount.currency} className="block whitespace-nowrap">
            {formatAmount(amount)}
          </span>
        ))}
      </td>
    </tr>
  );
}

function Pager({ label, pageIndex, pageCount, onPage }: { label: string; pageIndex: number; pageCount: number; onPage: (index: number) => void }) {
  const step = (text: string, target: number, enabled: boolean) => (
    <button type="button" disabled={!enabled} onClick={() => onPage(target)} className="text-[var(--color-link-text)] hover:underline disabled:cursor-default disabled:text-[var(--color-text-disabled)] disabled:no-underline">
      {text}
    </button>
  );
  return (
    <nav aria-label="Pages" className="mt-4 flex items-center justify-center gap-6 text-[15px]">
      {step("First", 0, pageIndex > 0)}
      {step("Previous", pageIndex - 1, pageIndex > 0)}
      <span className="font-medium text-[var(--color-text-global)]">{label}</span>
      {step("Next", pageIndex + 1, pageIndex < pageCount - 1)}
      {step("Last", pageCount - 1, pageIndex < pageCount - 1)}
    </nav>
  );
}

export function TransactionsScreen() {
  // useSearchParams needs a boundary in a static export.
  return (
    <Suspense fallback={null}>
      <TransactionsContent />
    </Suspense>
  );
}

/**
 * Every transaction in a date range, newest first, read-only
 * (docs/parity/transactions.md): a page of 100 at a time from gl-node, with
 * its total (gl-node 0.7.0); the filter, which gl-node can't do, loads the
 * whole range once and searches it. A row opens the entry; its address
 * carries it, as it does the dates, the search and the page, so the list
 * comes back as it was left (docs/parity/app-shell.md).
 */
function TransactionsContent() {
  const searchParameters = useSearchParams();
  const router = useRouter();
  const allows = useAllows();
  const { active } = useCompanies();
  const parameters = new URLSearchParams(searchParameters.toString());
  const filter = readPeriodFilter(parameters, new Date(), TRANSACTION_PERIOD_CHOICES);
  const datesQuery = periodQuery(filter, TRANSACTION_PERIOD_CHOICES);
  const openTxid = parameters.get("txid");
  // The choice, the search and the page, read as they're written (a key pressed in the search shows at once).
  const address = useAddressQuery();
  const show = readChoice(address, "show", SHOW_CHOICES, "all");
  const range: JournalRange = { from: filter.range.from ?? EARLIEST_DATE, to: filter.range.to ?? LATEST_DATE, bankChanged: show === "changed" };
  const text = address.get("search") ?? "";
  const pageIndex = readPageIndex(address);
  const filtering = text.trim() !== "";
  const showParameter = choiceParameter("show", show, "all");
  const query = joinParameters(datesQuery, showParameter, textParameter("search", text), pageParameter(pageIndex));
  // Changed dates, choice or search go back to the first page.
  const showChoice = (next: ShowChoice) => replaceReportQuery(PATH, joinParameters(datesQuery, choiceParameter("show", next, "all"), textParameter("search", text)));
  const showSearch = (next: string) => replaceReportQuery(PATH, joinParameters(datesQuery, showParameter, textParameter("search", next)));
  const showPage = (next: number) => replaceReportQuery(PATH, joinParameters(datesQuery, showParameter, textParameter("search", text), pageParameter(next)));
  // Each heading's right edge resizes its column; Description takes what's left.
  const columns = useColumnResize("transactions", 6, 3);
  // Without a filter, gl-node's page; while one loads, the page shown stays (dimmed). With one, the whole range.
  const pageLoad = useLedgerLoad(loadPage, JSON.stringify(filtering ? null : { range, offset: pageIndex * ROWS_PER_PAGE }), { keepPrevious: true });
  const rangeLoad = useLedgerLoad(loadRange, JSON.stringify(filtering ? range : null));
  const loaded = filtering ? rangeLoad : pageLoad;

  let shown: readonly TransactionEntry[] = [];
  let page = listPage(0, 0);
  const names = (filtering ? rangeLoad.data?.names : pageLoad.data?.names) ?? NO_NAMES;
  if (filtering && rangeLoad.data) {
    const matches = pageOf(filterEntries(rangeLoad.data.entries, text, names), pageIndex);
    shown = matches.rows;
    page = matches;
  } else if (!filtering && pageLoad.data) {
    shown = pageLoad.data.entries;
    // The page asked for, from the last total: the pager says the new page while it loads.
    page = listPage(pageLoad.data.total, pageIndex);
  }
  const listed = loaded.data !== null;
  // A page past the end (page 9 of 3, from an old address) shows the last.
  const lastShown = listed && page.pageIndex < pageIndex ? page.pageIndex : null;
  useEffect(() => {
    if (lastShown !== null) showPage(lastShown);
  });
  const openEntry = openTxid === null ? null : (shown.find((entry) => entry.txid === openTxid) ?? null);

  return (
    <>
      <PageHeader
        section="Accounting"
        title="Transactions"
        actions={
          allows("appendTransaction") ? (
            <DropdownMenu
              align="right"
              items={[{ label: "Journal entry", onSelect: () => router.push("/app/journal") }]}
              trigger={(attributes) => (
                <Button {...attributes} variant="primary">
                  New transaction
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                </Button>
              )}
            />
          ) : null
        }
      />

      <div className="mb-4 flex flex-wrap items-end gap-5">
        <PeriodFilters filter={filter} choices={TRANSACTION_PERIOD_CHOICES} label="Dates" onChange={(next) => replaceReportQuery(PATH, joinParameters(periodQuery(next, TRANSACTION_PERIOD_CHOICES), showParameter, textParameter("search", text)))} />
        <FilterSelect label="Show" value={show} options={SHOW_OPTIONS} onChange={showChoice} />
        <div className="relative w-[390px] max-w-full">
          <InputField aria-label="Filter by number, payee, description or account" placeholder="Filter by number, payee, description or account" value={text} onChange={(event) => showSearch(event.target.value)} size="sm" className="pl-9" />
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-icon-secondary)]" aria-hidden="true" />
        </div>
      </div>

      <div className={`overflow-x-auto transition-opacity motion-reduce:transition-none ${loaded.loading && loaded.data !== null ? "opacity-60" : ""}`} aria-busy={loaded.loading}>
        <table style={columns.tableStyle} className={`${COLUMN_LINES} w-full min-w-[900px] table-fixed border-collapse`}>
          <colgroup>
            <col style={columns.columnStyle(0, { width: "10%" })} />
            <col style={columns.columnStyle(1, { width: "7%" })} />
            <col style={columns.columnStyle(2, { width: "17%" })} />
            <col style={columns.columnStyle(3, { width: "25%" })} />
            <col style={columns.columnStyle(4, { width: "28%" })} />
            <col style={columns.columnStyle(5, { width: "13%" })} />
          </colgroup>
          <thead className="text-[var(--color-text-global)]">
            <tr className="border-b border-[var(--color-table-divider-strong)]">
              <th className={HEADER_CELL}>
                Date
                {columns.handle(0, "Date")}
              </th>
              <th className={HEADER_CELL}>
                No.
                {columns.handle(1, "No.")}
              </th>
              <th className={HEADER_CELL}>
                Payee
                {columns.handle(2, "Payee")}
              </th>
              <th className={HEADER_CELL}>
                Description
                {columns.handle(3, "Description")}
              </th>
              <th className={HEADER_CELL}>
                Accounts
                {columns.handle(4, "Accounts")}
              </th>
              <th className={`${HEADER_CELL} text-right`}>
                Amount
                {columns.handle(5, "Amount")}
              </th>
            </tr>
          </thead>
          <tbody>
            {loaded.error !== null ? (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center">
                  <span role="alert" className="flex flex-col items-center gap-3 text-sm text-[var(--color-negative)]">
                    {connectionErrorMessage(loaded.error, active?.nodeUrl ?? "")}
                    <RetryButton error={loaded.error} onRetry={loaded.retry} />
                  </span>
                </td>
              </tr>
            ) : !listed ? (
              Array.from({ length: SKELETON_ROWS }, (unused, index) => (
                <tr key={index} className="border-t border-[var(--color-table-divider)]" role={index === 0 ? "status" : undefined} aria-label={index === 0 ? "Loading the transactions" : undefined}>
                  {Array.from({ length: 6 }, (unusedCell, cell) => (
                    <td key={cell} className={CELL}>
                      <Skeleton className="h-3.5 w-3/4 rounded" />
                    </td>
                  ))}
                </tr>
              ))
            ) : shown.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-sm text-[var(--color-text-primary)]">
                  {show === "changed" ? NO_BANK_CHANGES : "No transactions in this period."}
                </td>
              </tr>
            ) : (
              shown.map((entry) => <EntryRow key={entry.txid} entry={entry} names={names} onOpen={() => replaceReportQuery(PATH, joinParameters(query, `txid=${encodeURIComponent(entry.txid)}`))} />)
            )}
          </tbody>
        </table>
      </div>
      {listed && shown.length > 0 ? <Pager label={page.label} pageIndex={page.pageIndex} pageCount={page.pageCount} onPage={showPage} /> : null}

      {openTxid !== null ? (
        <TransactionDialog txid={openTxid} entry={openEntry} names={names} nodeUrl={active?.nodeUrl ?? ""} onClose={() => replaceReportQuery(PATH, query)} />
      ) : null}
    </>
  );
}
