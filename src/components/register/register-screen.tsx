"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";

import { PeriodFilters, replaceReportQuery } from "@/components/reports/report-filters";
import { TransactionDialog } from "@/components/transactions/transaction-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { RegisterAccountsDocument, RegisterDocument, type RegisterQuery } from "@/graphql/generated/ledger/register";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { useLedgerQuery } from "@/lib/gl-node/use-ledger-query";
import { formatAmount } from "@/lib/money/format-amount";
import { formatShortDate } from "@/lib/reports/dates";
import { joinQuery } from "@/lib/reports/report-columns";
import { EARLIEST_DATE, LATEST_DATE, periodQuery, readPeriodFilter } from "@/lib/reports/report-period";
import {
  REGISTER_PAGE_SIZE,
  REGISTER_PERIOD_CHOICES,
  amountCell,
  amountColumns,
  isBankingAccount,
  otherAccountCell,
  registerAccounts,
  registerPage,
  registerTitle,
  shownBalance
} from "@/lib/register/register";
import { entryReference } from "@/lib/transactions/entry-metadata";
import { accountTitle } from "@/lib/transactions/transaction-rows";

const PATH = "/app/register";
const HEADER_CELL = "px-[10px] text-left text-xs font-semibold uppercase tracking-wide text-[var(--color-text-global)]";
const CELL = "px-[10px] py-1.5 align-top text-sm leading-[21px]";
const COLUMN_COUNT = 7;

type RegisterAccount = RegisterQuery["accounts"][number];
type RegisterRow = RegisterQuery["register"][number];

function registerHref(account: string): string {
  return `${PATH}?account=${encodeURIComponent(account)}`;
}

/** The account selector under the title (the old *Register bank*). */
function AccountSelector({ accounts, value }: { accounts: readonly RegisterAccount[]; value: string }) {
  const router = useRouter();
  return (
    <Select
      label="Account"
      value={value}
      onChange={(account) => router.replace(registerHref(account))}
      options={registerAccounts(accounts).map((account) => ({ value: account.name, label: accountTitle(account.name) }))}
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
        <Link href="/app/banking" className="ml-3 font-medium text-[var(--color-link-text)] hover:underline">
          &lt; Back To Banking
        </Link>
      ) : null}
    </nav>
  );
}

function Lines({ amounts }: { amounts: readonly { number: string; currency: string }[] }) {
  return (
    <>
      {amounts.map((amount) => (
        <span key={amount.currency} className="block whitespace-nowrap">
          {formatAmount(amount)}
        </span>
      ))}
    </>
  );
}

function RowView({ row, accountName, onOpen }: { row: RegisterRow; accountName: string; onOpen: () => void }) {
  const date = formatShortDate(row.date);
  const cell = amountCell(row.amount);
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
        {row.flag === "!" ? (
          <Badge variant="warning" size="sm" className="ml-2">
            Needs review
          </Badge>
        ) : null}
      </td>
      {/* Ref No. (the entry's ui-ref), and Account under it, as QuickBooks. */}
      <td className={`${CELL} text-[var(--color-text-primary)]`}>
        {entryReference(row.entryMetadata) !== "" ? (
          <span className="block truncate text-[var(--color-text-global)]" title={entryReference(row.entryMetadata)}>
            {entryReference(row.entryMetadata)}
          </span>
        ) : null}
        <span className="block truncate" title={row.otherAccounts.map(accountTitle).join(", ")}>
          {otherAccountCell(row.otherAccounts)}
        </span>
      </td>
      <td className={`${CELL} truncate text-[var(--color-text-global)]`}>{row.payee}</td>
      <td className={`${CELL} text-[var(--color-text-primary)]`}>{row.narration}</td>
      <td className={`${CELL} text-right tabular-nums text-[var(--color-text-global)]`}>{cell.column === 0 ? formatAmount(cell.shown) : ""}</td>
      <td className={`${CELL} text-right tabular-nums text-[var(--color-text-global)]`}>{cell.column === 1 ? formatAmount(cell.shown) : ""}</td>
      <td className={`${CELL} text-right tabular-nums text-[var(--color-text-global)]`}>
        <Lines amounts={shownBalance(accountName, row.balance)} />
        {row.exact ? null : <span className="text-xs text-[var(--color-icon-secondary)]">(rounded)</span>}
      </td>
    </tr>
  );
}

function BodyMessage({ children }: { children: ReactNode }) {
  return (
    <tr>
      <td colSpan={COLUMN_COUNT} className="px-3 py-6 text-center text-sm text-[var(--color-text-primary)]">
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
  const query = joinQuery(`account=${encodeURIComponent(accountName)}`, datesQuery);
  const openTxid = parameters.get("txid");
  // The page goes back to the first when the account or the dates change.
  const [paging, setPaging] = useState({ query, pageIndex: 0 });
  const pageIndex = paging.query === query ? paging.pageIndex : 0;
  const answer = useLedgerQuery(RegisterDocument, {
    account: accountName,
    from: filter.range.from && filter.range.from !== EARLIEST_DATE ? filter.range.from : null,
    to: filter.range.to && filter.range.to !== LATEST_DATE ? filter.range.to : null,
    limit: REGISTER_PAGE_SIZE + 1,
    offset: pageIndex * REGISTER_PAGE_SIZE
  });

  const account = answer.data ? (registerAccounts(answer.data.accounts).find((each) => each.name === accountName) ?? null) : null;
  if (answer.data && account === null) return <ChooseAccount />;
  const shownAccount = account ?? { name: accountName, closedOn: null, metadata: [] };
  const title = registerTitle(shownAccount);
  const [outLabel, inLabel] = amountColumns(shownAccount);
  const page = registerPage(answer.data?.register ?? [], pageIndex);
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
        <div className="text-right" aria-label="Ending Balance" role="group">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-icon-secondary)]">Ending Balance</p>
          <div className="text-2xl text-[var(--color-text-global)] tabular-nums">
            {answer.data === null ? <Skeleton className="ml-auto h-7 w-32 rounded" /> : <Lines amounts={latest ? shownBalance(accountName, latest.balance) : []} />}
            {answer.data !== null && !latest ? formatAmount({ number: "0", currency: "" }) : null}
          </div>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-end justify-between gap-5">
        <PeriodFilters filter={filter} choices={REGISTER_PERIOD_CHOICES} label="Dates" onChange={(next) => replaceReportQuery(PATH, joinQuery(`account=${encodeURIComponent(accountName)}`, periodQuery(next, REGISTER_PERIOD_CHOICES)))} />
        <nav aria-label="Pages" className="flex items-center gap-5 text-[15px]">
          <button type="button" disabled={pageIndex === 0} onClick={() => setPaging({ query, pageIndex: pageIndex - 1 })} className="text-[var(--color-link-text)] hover:underline disabled:cursor-default disabled:text-[var(--color-text-disabled)] disabled:no-underline">
            Previous
          </button>
          <span className="font-medium text-[var(--color-text-global)]">{page.label}</span>
          <button type="button" disabled={!page.hasNext} onClick={() => setPaging({ query, pageIndex: pageIndex + 1 })} className="text-[var(--color-link-text)] hover:underline disabled:cursor-default disabled:text-[var(--color-text-disabled)] disabled:no-underline">
            Next
          </button>
        </nav>
      </div>

      <div className={`overflow-x-auto transition-opacity motion-reduce:transition-none ${answer.loading && answer.data !== null ? "opacity-60" : ""}`} aria-busy={answer.loading}>
        <table className="w-full min-w-[1000px] table-fixed border-collapse">
          <colgroup>
            <col style={{ width: "13%" }} />
            <col style={{ width: "17%" }} />
            <col style={{ width: "16%" }} />
            <col style={{ width: "18%" }} />
            <col style={{ width: "11%" }} />
            <col style={{ width: "11%" }} />
            <col style={{ width: "14%" }} />
          </colgroup>
          <thead>
            <tr>
              <th className={`${HEADER_CELL} pt-2`}>Date</th>
              <th className={`${HEADER_CELL} pt-2`}>Ref No.</th>
              <th className={`${HEADER_CELL} pt-2`}>Payee</th>
              <th className={`${HEADER_CELL} pt-2`}>Memo</th>
              <th className={`${HEADER_CELL} pt-2 text-right`}>{outLabel}</th>
              <th className={`${HEADER_CELL} pt-2 text-right`}>{inLabel}</th>
              <th className={`${HEADER_CELL} pt-2 text-right`}>Balance</th>
            </tr>
            <tr className="border-b border-[var(--color-table-divider-strong)]">
              <th className={`${HEADER_CELL} pb-2`} />
              <th className={`${HEADER_CELL} pb-2 font-normal normal-case tracking-normal`}>Account</th>
              <th colSpan={5} />
            </tr>
          </thead>
          <tbody>
            {answer.error !== null ? (
              <BodyMessage>
                <span role="alert" className="flex flex-col items-center gap-3 text-[var(--color-negative)]">
                  {connectionErrorMessage(answer.error, active?.nodeUrl ?? "")}
                  <Button size="sm" onClick={answer.retry}>
                    Try again
                  </Button>
                </span>
              </BodyMessage>
            ) : answer.data === null ? (
              Array.from({ length: 8 }, (unused, index) => (
                <tr key={index} className="border-t border-[var(--color-table-divider)]" role={index === 0 ? "status" : undefined} aria-label={index === 0 ? "Loading the register" : undefined}>
                  {Array.from({ length: COLUMN_COUNT }, (unusedCell, cell) => (
                    <td key={cell} className={CELL}>
                      <Skeleton className="h-3.5 w-3/4 rounded" />
                    </td>
                  ))}
                </tr>
              ))
            ) : page.rows.length === 0 ? (
              <BodyMessage>{dated ? "No transactions in these dates." : "No transactions in this register."}</BodyMessage>
            ) : (
              page.rows.map((row) => <RowView key={row.id} row={row} accountName={accountName} onOpen={() => replaceReportQuery(PATH, joinQuery(query, `txid=${encodeURIComponent(row.txid)}`))} />)
            )}
          </tbody>
        </table>
      </div>

      {openTxid !== null ? <TransactionDialog txid={openTxid} entry={null} rangeLoaded nodeUrl={active?.nodeUrl ?? ""} onClose={() => replaceReportQuery(PATH, query)} /> : null}
    </>
  );
}

function RegisterContent() {
  const searchParameters = useSearchParams();
  const account = searchParameters.get("account") ?? "";
  return account === "" ? <ChooseAccount /> : <AccountRegister key={account} accountName={account} />;
}

/**
 * One balance sheet account's register, read-only (docs/parity/register.md):
 * its lines newest first, 100 a page, each with the balance after it, from
 * one request; a row opens its entry.
 */
export function RegisterScreen() {
  // useSearchParams needs a boundary in a static export.
  return (
    <Suspense fallback={null}>
      <RegisterContent />
    </Suspense>
  );
}
