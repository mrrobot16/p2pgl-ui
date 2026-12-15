"use client";

import { ChevronDown } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";

import { RememberedLink } from "@/components/layout/remembered-link";
import type { EntryRowHandle } from "@/components/register/entry-row-fields";
import { EntryRowWaiting } from "@/components/register/entry-row-waiting";
import { QuickAdd } from "@/components/register/quick-add";
import { useRegisterColumns } from "@/components/register/register-columns";
import { RegisterPager } from "@/components/register/register-pager";
import { BalanceLines, CELL, RowView, type RegisterRow } from "@/components/register/register-row";
import { PeriodFilters, replaceReportQuery } from "@/components/reports/report-filters";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { Select } from "@/components/ui/select";
import { COLUMN_LINES, useColumnResize } from "@/components/ui/column-resize";
import { Skeleton } from "@/components/ui/skeleton";
import { RetryButton } from "@/components/ui/retry-button";
import { RegisterAccountsDocument, RegisterDocument, type RegisterQuery } from "@/graphql/generated/ledger/register";
import { useTickedRows } from "@/hooks/use-ticked-rows";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { useAllows } from "@/lib/companies/use-key-holder";
import { useLedgerQuery } from "@/lib/gl-node/use-ledger-query";
import { formatAmount } from "@/lib/money/format-amount";
import { joinParameters, pageParameter, readPageIndex } from "@/lib/navigation/list-address";
import { EARLIEST_DATE, LATEST_DATE, periodQuery, readPeriodFilter } from "@/lib/reports/report-period";
import {
  REGISTER_PAGE_SIZE,
  REGISTER_PERIOD_CHOICES,
  amountColumns,
  isBankingAccount,
  registerAccounts,
  registerPager,
  registerTitle,
  shownBalance
} from "@/lib/register/register";
import { addLabel, entryTypeLabel, quickAddTypes, registerEntryTypes, type RegisterEntryType } from "@/lib/register/entry-types";
import { accountTitle, entryRowName } from "@/lib/transactions/transaction-rows";
import { accountNames, searchWords } from "@/lib/accounts/account-display";

// Loaded when a row is opened, and when *Add* is clicked.
const TransactionDialog = dynamic(() => import("@/components/transactions/transaction-dialog").then((loaded) => loaded.TransactionDialog), { ssr: false });
const RegisterEntryRow = dynamic(() => import("@/components/register/entry-rows").then((loaded) => loaded.RegisterEntryRow), { ssr: false, loading: EntryRowWaiting });
// With the first tick (docs/parity/editing.md, part 4).
const TickedDelete = dynamic(() => import("@/components/transactions/ticked-delete").then((loaded) => loaded.TickedDelete), { ssr: false });

const PATH = "/app/register";
const HEADER_CELL = "relative overflow-hidden text-ellipsis whitespace-nowrap px-[10px] text-left text-xs font-semibold uppercase tracking-wide text-[var(--color-text-global)]";

type RegisterAccount = RegisterQuery["accounts"][number];

function registerHref(account: string): string {
  return `${PATH}?account=${encodeURIComponent(account)}`;
}

/** The account selector under the title (the old *Register bank*). */
function AccountSelector({ accounts, value }: { accounts: readonly RegisterAccount[]; value: string }) {
  const router = useRouter();
  const names = accountNames(accounts);
  return (
    <Select
      label="Account"
      value={value}
      onChange={(account) => router.replace(registerHref(account))}
      options={registerAccounts(accounts).map((account) => ({ value: account.name, label: accountTitle(account.name, names), keywords: searchWords(account.name) }))}
      placeholder="Choose an account"
      allowCustomValue={false}
      size="sm"
      className="w-72"
    />
  );
}

function Breadcrumb({ title, banking }: { title: string; banking: boolean }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap items-center gap-1.5 text-sm leading-[21px] text-[var(--color-text-primary)]">
      <span>Accounting</span>
      <span aria-hidden="true">/</span>
      <Link href="/app/chart-of-accounts" className="hover:text-[var(--color-link-text)] hover:underline">
        Chart of accounts
      </Link>
      <span aria-hidden="true">/</span>
      <span aria-current="page">{title}</span>
      {banking ? (
        <RememberedLink href="/app/banking" className="ml-3 font-medium text-[var(--color-link-text)] hover:underline">
          &lt; Back To Banking
        </RememberedLink>
      ) : null}
    </nav>
  );
}

/** *Add check* ▾ (docs/parity/register.md, *Entering transactions*): opens the entry row; its menu picks the type, or opens the Journal Entry form. */
function AddTransaction({ types, onAdd, onJournal }: { types: readonly RegisterEntryType[]; onAdd: (type: RegisterEntryType) => void; onJournal: () => void }) {
  const [chosen, setChosen] = useState(types[0]);
  const add = (type: RegisterEntryType) => {
    setChosen(type);
    onAdd(type);
  };
  return (
    <div className="flex items-center">
      <Button variant="secondary" onClick={() => add(chosen)} className="!rounded-r-none">
        {addLabel(chosen)}
      </Button>
      <DropdownMenu
        align="left"
        items={[...types.map((type) => ({ label: entryTypeLabel(type), onSelect: () => add(type) })), { label: "Journal entry", onSelect: onJournal }]}
        trigger={(attributes) => (
          <Button {...attributes} variant="secondary" aria-label="More transaction types" className="!min-w-0 !rounded-l-none border-l-0 px-2">
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      />
    </div>
  );
}

function BodyMessage({ children }: { children: ReactNode }) {
  const { columnCount } = useRegisterColumns();
  return (
    <tr>
      <td colSpan={columnCount} className="px-3 py-6 text-center text-sm text-[var(--color-text-primary)]">
        {children}
      </td>
    </tr>
  );
}

/** An address naming no register: the selector, to choose one. */
function ChooseAccount() {
  const { active } = useCompanies();
  const answer = useLedgerQuery(RegisterAccountsDocument, {});
  return (
    <>
      <Breadcrumb title="Register" banking={false} />
      <h1 className="mb-4 text-[32px] font-normal leading-10 text-[var(--color-text-global)]">Register</h1>
      {answer.error !== null ? (
        <p role="alert" className="text-sm text-[var(--color-negative)]">
          {connectionErrorMessage(answer.error, active?.nodeUrl ?? "")}
        </p>
      ) : (
        <div className="flex flex-col items-start gap-4">
          <p className="text-sm text-[var(--color-text-primary)]">Choose an account to see its register.</p>
          {answer.data ? <AccountSelector accounts={answer.data.accounts} value="" /> : <Skeleton className="h-8 w-72 rounded" />}
        </div>
      )}
    </>
  );
}

function AccountRegister({ accountName }: { accountName: string }) {
  const searchParameters = useSearchParams();
  const { active } = useCompanies();
  const parameters = new URLSearchParams(searchParameters.toString());
  const filter = readPeriodFilter(parameters, new Date(), REGISTER_PERIOD_CHOICES);
  const datesQuery = periodQuery(filter, REGISTER_PERIOD_CHOICES);
  const accountQuery = `account=${encodeURIComponent(accountName)}`;
  // The page is in the address too, so the register comes back as it was left (docs/parity/app-shell.md); changed dates go back to the first.
  const pageIndex = readPageIndex(parameters);
  const query = joinParameters(accountQuery, datesQuery, pageParameter(pageIndex));
  const openTxid = parameters.get("txid");
  const allows = useAllows();
  const router = useRouter();
  const [entering, setEntering] = useState<RegisterEntryType | null>(null);
  // A row opened to edit, in its place (docs/parity/editing.md, part 3), for a key that may.
  const [editing, setEditing] = useState<RegisterRow | null>(null);
  // Counts the rows quick-add starts: each is a new one, with nothing typed.
  const [startedRows, setStartedRows] = useState(0);
  const entryRow = useRef<EntryRowHandle>(null);
  // `new=check` (Home's actions): that row starts once the account is known.
  const [askedEntry, setAskedEntry] = useState(parameters.get("new"));
  // Checkboxes for a key that may delete; another page, or other dates, starts with none ticked.
  const { first, columnCount, canDelete } = useRegisterColumns();
  const { ticked, used, tick, clear } = useTickedRows(query);
  // Each heading's right edge resizes its column; Memo takes what's left. Without checkboxes the columns count from Date.
  const columns = useColumnResize(canDelete ? "register" : "register-read", columnCount, first + 3);
  const answer = useLedgerQuery(RegisterDocument, {
    account: accountName,
    from: filter.range.from && filter.range.from !== EARLIEST_DATE ? filter.range.from : null,
    to: filter.range.to && filter.range.to !== LATEST_DATE ? filter.range.to : null,
    limit: REGISTER_PAGE_SIZE,
    offset: pageIndex * REGISTER_PAGE_SIZE
  });

  // The page asked for, from gl-node's count: the pager says the new page while it loads.
  const pager = registerPager(answer.data?.registerPage.total ?? 0, pageIndex);
  // A page past the end (from an old address) shows the last.
  const lastShown = answer.data !== null && pager.pageIndex < pageIndex ? pager.pageIndex : null;
  useEffect(() => {
    if (lastShown !== null || parameters.has("new")) replaceReportQuery(PATH, joinParameters(accountQuery, datesQuery, pageParameter(lastShown ?? pageIndex)));
  });

  const account = answer.data ? (registerAccounts(answer.data.accounts).find((each) => each.name === accountName) ?? null) : null;
  if (answer.data && account === null) return <ChooseAccount />;
  const entryTypes = account !== null && allows("appendTransaction") ? registerEntryTypes(account) : [];
  if (account !== null && askedEntry !== null) {
    setAskedEntry(null);
    setEntering(entryTypes.find((type) => type === askedEntry) ?? null);
  }
  /** Leaves the open row for what's chosen (quick-add, the Journal Entry form): one with something typed asks first. */
  async function leaveRow(next: () => void) {
    if (entryRow.current === null || (await entryRow.current.mayDiscard())) next();
  }
  const openJournal = () => void leaveRow(() => router.push("/app/journal"));
  function startRow(type: RegisterEntryType) {
    setEditing(null);
    setStartedRows(startedRows + 1);
    setEntering(type);
  }
  // A key that can edit opens the row in place; any other, and a row the bank changed (its note and *Use the bank's version* are the window's), the transaction's window.
  function openRow(row: RegisterRow) {
    if (!allows("editTransaction") || row.bankChange) replaceReportQuery(PATH, joinParameters(query, `txid=${encodeURIComponent(row.txid)}`));
    else if (editing?.id !== row.id)
      void leaveRow(() => {
        setEntering(null);
        setEditing(row);
      });
  }
  const closeEditing = () => setEditing(null);
  const shownAccount = account ?? { name: accountName, closedOn: null, metadata: [] };
  const title = registerTitle(shownAccount);
  const [outLabel, inLabel] = amountColumns(shownAccount);
  const rows = answer.data?.registerPage.rows ?? [];
  const names = accountNames(answer.data?.accounts ?? []);
  // By entry, not row: one with several lines here is ticked, and deleted, once. The one open to edit has *Delete* of its own.
  const tickable = new Map(rows.filter((row) => row.txid !== editing?.txid).map((row) => [row.txid, { txid: row.txid, date: row.date, label: entryRowName(row) }]));
  const tickedEntries = [...tickable.values()].filter((entry) => ticked.has(entry.txid));
  const latest = answer.data?.latest[0] ?? null;
  const dated = datesQuery !== "";

  return (
    <>
      <Breadcrumb title={title} banking={account !== null && isBankingAccount(account)} />
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-[32px] font-normal leading-10 text-[var(--color-text-global)]">{title}</h1>
          {answer.data ? <AccountSelector accounts={answer.data.accounts} value={accountName} /> : <Skeleton className="h-8 w-72 rounded" />}
        </div>
        <div className="flex flex-col items-end gap-3">
          {/* Its place is kept until the account is known, so nothing moves. */}
          {allows("appendTransaction") ? (
            <div className={account === null ? "invisible" : undefined}>
              <QuickAdd types={quickAddTypes(shownAccount)} onAdd={(type) => void leaveRow(() => startRow(type))} onJournal={openJournal} />
            </div>
          ) : null}
          <div className="text-right" aria-label="Ending Balance" role="group">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-icon-secondary)]">Ending Balance</p>
            <div className="text-2xl text-[var(--color-text-global)] tabular-nums">
              {answer.data === null ? <Skeleton className="ml-auto h-7 w-32 rounded" /> : <BalanceLines amounts={latest ? shownBalance(accountName, latest.balance) : []} />}
              {answer.data !== null && !latest ? formatAmount({ number: "0", currency: "" }) : null}
            </div>
          </div>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-end justify-between gap-5">
        <div className="flex flex-wrap items-end gap-5">
          <PeriodFilters filter={filter} choices={REGISTER_PERIOD_CHOICES} label="Dates" onChange={(next) => replaceReportQuery(PATH, joinParameters(accountQuery, periodQuery(next, REGISTER_PERIOD_CHOICES)))} />
          {entryTypes.length > 0 ? <AddTransaction types={entryTypes} onAdd={(type) => (editing === null ? setEntering(type) : void leaveRow(() => startRow(type)))} onJournal={openJournal} /> : null}
        </div>
        {/* Its place is kept while there are no rows yet (hidden, out of reach), so nothing moves when they come. */}
        <div className={answer.data !== null && rows.length > 0 ? undefined : "invisible"}>
          <RegisterPager pager={pager} onPage={(next) => replaceReportQuery(PATH, joinParameters(accountQuery, datesQuery, pageParameter(next)))} />
        </div>
      </div>

      {/* With the entry row open, room under it for its lists. */}
      <div className={`overflow-x-auto transition-opacity motion-reduce:transition-none ${entering !== null || editing !== null ? "min-h-[30rem]" : ""} ${answer.loading && answer.data !== null ? "opacity-60" : ""}`} aria-busy={answer.loading}>
        <table style={columns.tableStyle} className={`${COLUMN_LINES} w-full min-w-[1000px] table-fixed border-collapse`}>
          <colgroup>
            {canDelete ? <col style={columns.columnStyle(0, { width: "40px" })} /> : null}
            <col style={columns.columnStyle(first, { width: "13%" })} />
            <col style={columns.columnStyle(first + 1, { width: "14%" })} />
            <col style={columns.columnStyle(first + 2, { width: "19%" })} />
            <col style={columns.columnStyle(first + 3)} />
            <col style={columns.columnStyle(first + 4, { width: "11%" })} />
            <col style={columns.columnStyle(first + 5, { width: "11%" })} />
            <col style={columns.columnStyle(first + 6, { width: "14%" })} />
          </colgroup>
          <thead>
            <tr>
              {canDelete ? (
                <th className="px-3 pt-2 text-left">
                  <Checkbox
                    aria-label="Select all on this page"
                    checked={tickedEntries.length > 0 && tickedEntries.length === tickable.size}
                    indeterminate={tickedEntries.length > 0 && tickedEntries.length < tickable.size}
                    onChange={(event) => tick([...tickable.keys()], event.target.checked)}
                  />
                </th>
              ) : null}
              <th className={`${HEADER_CELL} pt-2`}>
                Date
                {columns.handle(first, "Date")}
              </th>
              <th className={`${HEADER_CELL} pt-2`}>
                Ref No.
                {columns.handle(first + 1, "Ref No.")}
              </th>
              <th className={`${HEADER_CELL} pt-2`}>
                Payee
                {columns.handle(first + 2, "Payee")}
              </th>
              <th className={`${HEADER_CELL} pt-2`}>
                Memo
                {columns.handle(first + 3, "Memo")}
              </th>
              <th className={`${HEADER_CELL} pt-2 text-right`}>
                {outLabel}
                {columns.handle(first + 4, outLabel)}
              </th>
              <th className={`${HEADER_CELL} pt-2 text-right`}>
                {inLabel}
                {columns.handle(first + 5, inLabel)}
              </th>
              <th className={`${HEADER_CELL} pt-2 text-right`}>
                Balance
                {columns.handle(first + 6, "Balance")}
              </th>
            </tr>
            <tr className="border-b border-[var(--color-table-divider-strong)]">
              {canDelete ? <th /> : null}
              <th className={`${HEADER_CELL} pb-2`} />
              <th className={`${HEADER_CELL} pb-2 font-normal normal-case tracking-normal`}>Type</th>
              <th className={`${HEADER_CELL} pb-2 font-normal normal-case tracking-normal`}>Account</th>
              <th colSpan={4} />
            </tr>
          </thead>
          <tbody>
            {entering !== null ? <RegisterEntryRow kind="add" key={startedRows} handle={entryRow} type={entering} account={accountName} columns={[outLabel, inLabel]} rows={rows} onSaved={answer.retry} onClose={() => setEntering(null)} /> : null}
            {answer.error !== null ? (
              <BodyMessage>
                <span role="alert" className="flex flex-col items-center gap-3 text-[var(--color-negative)]">
                  {connectionErrorMessage(answer.error, active?.nodeUrl ?? "")}
                  <RetryButton error={answer.error} onRetry={answer.retry} />
                </span>
              </BodyMessage>
            ) : answer.data === null ? (
              Array.from({ length: 8 }, (unused, index) => (
                <tr key={index} className="border-t border-[var(--color-table-divider)]" role={index === 0 ? "status" : undefined} aria-label={index === 0 ? "Loading the register" : undefined}>
                  {Array.from({ length: columnCount }, (unusedCell, cell) => (
                    <td key={cell} className={CELL}>
                      <Skeleton className="h-3.5 w-3/4 rounded" />
                    </td>
                  ))}
                </tr>
              ))
            ) : rows.length === 0 ? (
              <BodyMessage>{dated ? "No transactions in these dates." : "No transactions in this register."}</BodyMessage>
            ) : (
              rows.map((row) =>
                editing?.id === row.id ? (
                  <RegisterEntryRow
                    kind="edit"
                    key={row.id}
                    txid={row.txid}
                    handle={entryRow}
                    account={accountName}
                    columns={[outLabel, inLabel]}
                    rows={rows}
                    onSaved={() => {
                      closeEditing();
                      answer.retry();
                    }}
                    onClose={closeEditing}
                    onOpenForm={(txid) => router.push(`/app/journal?edit=${txid}`)}
                  />
                ) : (
                  <RowView
                    key={row.id}
                    row={row}
                    accountName={accountName}
                    names={names}
                    onOpen={() => openRow(row)}
                    ticked={tickable.has(row.txid) && ticked.has(row.txid)}
                    onTick={!canDelete ? undefined : tickable.has(row.txid) ? (checked) => tick([row.txid], checked) : null}
                  />
                )
              )
            )}
          </tbody>
        </table>
      </div>

      {used ? <TickedDelete entries={tickedEntries} names={names} onUntick={(txids) => tick(txids, false)} onClear={clear} /> : null}
      {openTxid !== null ? <TransactionDialog txid={openTxid} entry={null} names={names} nodeUrl={active?.nodeUrl ?? ""} onClose={() => replaceReportQuery(PATH, query)} /> : null}
    </>
  );
}

function RegisterContent() {
  const searchParameters = useSearchParams();
  const account = searchParameters.get("account") ?? "";
  return account === "" ? <ChooseAccount /> : <AccountRegister key={account} accountName={account} />;
}

/**
 * One balance sheet account's register (docs/parity/register.md): its
 * lines newest first, 100 a page, each with the balance after it, from one
 * request; a row opens its entry, and *Add* a row to enter one in.
 */
export function RegisterScreen() {
  // useSearchParams needs a boundary in a static export.
  return (
    <Suspense fallback={null}>
      <RegisterContent />
    </Suspense>
  );
}
