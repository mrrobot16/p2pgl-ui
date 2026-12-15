"use client";

import { ChevronDown, Search } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";

import { PageHeader } from "@/components/layout/page-header";
import { FilterSelect, PeriodFilters, replaceReportQuery } from "@/components/reports/report-filters";
import { EntryCells, HEADER_CELL, ListBody, Pager, ROW } from "@/components/transactions/transactions-table";
import { Button } from "@/components/ui/button";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { InputField } from "@/components/ui/input-field";
import { COLUMN_LINES, useColumnResize } from "@/components/ui/column-resize";
import { Checkbox } from "@/components/ui/checkbox";
import { useTickedRows } from "@/hooks/use-ticked-rows";
import { useAddressQuery } from "@/lib/browser/address-query";
import { useCompanies } from "@/lib/companies/use-companies";
import { useLedgerLoad, type LedgerLoad } from "@/lib/gl-node/use-ledger-load";
import { choiceParameter, joinParameters, pageParameter, readChoice, readPageIndex, textParameter } from "@/lib/navigation/list-address";
import { useAllows } from "@/lib/companies/use-key-holder";
import { EARLIEST_DATE, LATEST_DATE, TRANSACTION_PERIOD_CHOICES, periodQuery, readPeriodFilter } from "@/lib/reports/report-period";
import { NO_BANK_CHANGES } from "@/lib/transactions/bank-change";
import { NO_NAMES, type AccountNames } from "@/lib/accounts/account-display";
import { loadAccountNames, loadJournalRange, loadListPage, type JournalListPage, type JournalRange, type ListPageAsked } from "@/lib/transactions/journal-range";
import { ROWS_PER_PAGE, entryRowName, filterEntries, listPage, pageOf, type TransactionEntry } from "@/lib/transactions/transaction-rows";

// The window opens on a click or from the address, so its code (the history, Delete) waits for one (the performance skill).
const TransactionDialog = dynamic(() => import("@/components/transactions/transaction-dialog").then((loaded) => loaded.TransactionDialog), { ssr: false });
// With the first tick, and with *Deleted* chosen (docs/parity/editing.md, part 4).
const TickedDelete = dynamic(() => import("@/components/transactions/ticked-delete").then((loaded) => loaded.TickedDelete), { ssr: false });
const DeletedEntries = dynamic(() => import("@/components/transactions/deleted-entries").then((loaded) => loaded.DeletedEntries), { ssr: false });

const PATH = "/app/transactions";
/** *All transactions* ▾: every one, those the bank changed or withdrew since they were posted, or the deleted ones (docs/parity/editing.md, parts 1b and 4). */
type ShowChoice = "all" | "changed" | "deleted";
const SHOW_OPTIONS: readonly { value: ShowChoice; label: string }[] = [
  { value: "all", label: "All transactions" },
  { value: "changed", label: "Changed by bank" },
  { value: "deleted", label: "Deleted" }
];
const SHOW_CHOICES: readonly ShowChoice[] = SHOW_OPTIONS.map((option) => option.value);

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
  const deleted = show === "deleted";
  const filtering = !deleted && text.trim() !== "";
  const showParameter = choiceParameter("show", show, "all");
  const query = joinParameters(datesQuery, showParameter, textParameter("search", text), pageParameter(pageIndex));
  // Changed dates, choice or search go back to the first page.
  const showChoice = (next: ShowChoice) => replaceReportQuery(PATH, joinParameters(datesQuery, choiceParameter("show", next, "all"), textParameter("search", text)));
  const showSearch = (next: string) => replaceReportQuery(PATH, joinParameters(datesQuery, showParameter, textParameter("search", next)));
  const showPage = (next: number) => replaceReportQuery(PATH, joinParameters(datesQuery, showParameter, textParameter("search", text), pageParameter(next)));
  // Checkboxes for a key that may delete; another page, or other filters, starts with none ticked.
  const canDelete = allows("deleteTransactions");
  const { ticked, used, tick, clear } = useTickedRows(query);
  // Each heading's right edge resizes its column; Description takes what's left. Without checkboxes the columns count from Date.
  const first = canDelete ? 1 : 0;
  const columnCount = first + 6;
  const columns = useColumnResize(canDelete ? "transactions" : "transactions-read", columnCount, first + 3);
  // Without a filter, gl-node's page; while one loads, the page shown stays (dimmed). With one, the whole range.
  const pageLoad = useLedgerLoad(loadPage, JSON.stringify(filtering || deleted ? null : { range, offset: pageIndex * ROWS_PER_PAGE }), { keepPrevious: true });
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
  const shownTxids = shown.map((entry) => entry.txid);
  const tickedEntries = shown.filter((entry) => ticked.has(entry.txid));
  const openRow = (txid: string) => replaceReportQuery(PATH, joinParameters(query, `txid=${encodeURIComponent(txid)}`));
  const openEntry = openTxid === null ? null : (shown.find((entry) => entry.txid === openTxid) ?? null);
  const entryWindow = (shownNames: AccountNames) =>
    openTxid === null ? null : <TransactionDialog txid={openTxid} entry={openEntry} names={shownNames} nodeUrl={active?.nodeUrl ?? ""} onClose={() => replaceReportQuery(PATH, query)} />;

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
        {/* gl-node filters the deleted ones by neither dates nor text: greyed, and as they were when the list comes back. */}
        <fieldset disabled={deleted} className="contents">
          <PeriodFilters filter={filter} choices={TRANSACTION_PERIOD_CHOICES} label="Dates" onChange={(next) => replaceReportQuery(PATH, joinParameters(periodQuery(next, TRANSACTION_PERIOD_CHOICES), showParameter, textParameter("search", text)))} />
        </fieldset>
        <FilterSelect label="Show" value={show} options={SHOW_OPTIONS} onChange={showChoice} />
        <div className="relative w-[390px] max-w-full">
          <InputField aria-label="Filter by number, payee, description or account" placeholder="Filter by number, payee, description or account" value={text} disabled={deleted} onChange={(event) => showSearch(event.target.value)} size="sm" className="pl-9" />
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-icon-secondary)]" aria-hidden="true" />
        </div>
      </div>

      {deleted ? (
        <DeletedEntries pageIndex={pageIndex} onPage={showPage} onOpen={openRow} entryWindow={entryWindow} />
      ) : (
        <>
          <div className={`overflow-x-auto transition-opacity motion-reduce:transition-none ${loaded.loading && loaded.data !== null ? "opacity-60" : ""}`} aria-busy={loaded.loading}>
            <table style={columns.tableStyle} className={`${COLUMN_LINES} w-full min-w-[900px] table-fixed border-collapse`}>
              <colgroup>
                {canDelete ? <col style={columns.columnStyle(0, { width: "40px" })} /> : null}
                <col style={columns.columnStyle(first, { width: "10%" })} />
                <col style={columns.columnStyle(first + 1, { width: "7%" })} />
                <col style={columns.columnStyle(first + 2, { width: "17%" })} />
                <col style={columns.columnStyle(first + 3)} />
                <col style={columns.columnStyle(first + 4, { width: "28%" })} />
                <col style={columns.columnStyle(first + 5, { width: "13%" })} />
              </colgroup>
              <thead className="text-[var(--color-text-global)]">
                <tr className="border-b border-[var(--color-table-divider-strong)]">
                  {canDelete ? (
                    <th className="h-12 px-3 text-left">
                      <Checkbox
                        aria-label="Select all on this page"
                        checked={tickedEntries.length > 0 && tickedEntries.length === shown.length}
                        indeterminate={tickedEntries.length > 0 && tickedEntries.length < shown.length}
                        onChange={(event) => tick(shownTxids, event.target.checked)}
                      />
                    </th>
                  ) : null}
                  <th className={HEADER_CELL}>
                    Date
                    {columns.handle(first, "Date")}
                  </th>
                  <th className={HEADER_CELL}>
                    No.
                    {columns.handle(first + 1, "No.")}
                  </th>
                  <th className={HEADER_CELL}>
                    Payee
                    {columns.handle(first + 2, "Payee")}
                  </th>
                  <th className={HEADER_CELL}>
                    Description
                    {columns.handle(first + 3, "Description")}
                  </th>
                  <th className={HEADER_CELL}>
                    Accounts
                    {columns.handle(first + 4, "Accounts")}
                  </th>
                  <th className={`${HEADER_CELL} text-right`}>
                    Amount
                    {columns.handle(first + 5, "Amount")}
                  </th>
                </tr>
              </thead>
              <tbody>
                <ListBody loaded={loaded} columnCount={columnCount} loadingLabel="Loading the transactions" empty={shown.length > 0 ? null : show === "changed" ? NO_BANK_CHANGES : "No transactions in this period."}>
                  {shown.map((entry) => (
                    <tr key={entry.txid} onClick={() => openRow(entry.txid)} className={ROW}>
                      {canDelete ? (
                        // A click beside the checkbox doesn't open the row.
                        <td className="px-3 py-2 align-top" onClick={(event) => event.stopPropagation()}>
                          <Checkbox aria-label={`Select ${entryRowName(entry)}`} checked={ticked.has(entry.txid)} onChange={(event) => tick([entry.txid], event.target.checked)} />
                        </td>
                      ) : null}
                      <EntryCells entry={entry} names={names} onOpen={() => openRow(entry.txid)} />
                    </tr>
                  ))}
                </ListBody>
              </tbody>
            </table>
          </div>
          {listed && shown.length > 0 ? <Pager label={page.label} pageIndex={page.pageIndex} pageCount={page.pageCount} onPage={showPage} /> : null}

          {used ? <TickedDelete entries={tickedEntries.map((entry) => ({ txid: entry.txid, date: entry.date, label: entryRowName(entry) }))} names={names} onUntick={(txids) => tick(txids, false)} onClear={clear} /> : null}
          {entryWindow(names)}
        </>
      )}
    </>
  );
}
