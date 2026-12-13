"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { PlDetailTable } from "@/components/reports/pl-detail-table";
import { ReportBody } from "@/components/reports/report-body";
import { FilterSelect, PeriodFilters, replaceReportQuery } from "@/components/reports/report-filters";
import { ReportFrame } from "@/components/reports/report-frame";
import { PlDetailDocument, type PlDetailQuery } from "@/graphql/generated/ledger/pl-detail";
import { useCompanies } from "@/lib/companies/use-companies";
import { useLedgerLoad } from "@/lib/gl-node/use-ledger-load";
import { useLedgerQueries, type LedgerQueryState } from "@/lib/gl-node/use-ledger-query";
import { joinParameters } from "@/lib/navigation/list-address";
import { formatDateRange, type IsoDate } from "@/lib/reports/dates";
import { accountNames } from "@/lib/accounts/account-display";
import { accountTypes } from "@/lib/accounts/account-type-lookup";
import { FIRST_LIMIT, loadMoreLines, morePages, type MoreLinesAsked } from "@/lib/reports/pl-detail-lines";
import { accountChoices, collapsibleKeys, detailRows, findAccount, joinLines, lineCount, plDetailReport } from "@/lib/reports/pl-detail";
import { EARLIEST_DATE, LATEST_DATE, periodQuery, readPeriodFilter } from "@/lib/reports/report-period";
import { useCollapsedNames } from "@/lib/reports/use-collapsed-names";
import { accountTitle } from "@/lib/transactions/transaction-rows";

const PATH = "/app/reports/pl-detail";

// The entry's dialog, loaded when a line is opened: the report stays within its first-load budget.
const TransactionDialog = dynamic(() => import("@/components/transactions/transaction-dialog").then((loaded) => loaded.TransactionDialog), { ssr: false });
const ALL_ACCOUNTS = "";

/** What the first request was asked for: its period, and the date line it goes under. */
type Asked = { range: { from: IsoDate; to: IsoDate }; dateLine: string };

function accountQuery(account: string): string {
  return account === ALL_ACCOUNTS ? "" : `account=${encodeURIComponent(account)}`;
}

export function PlDetailScreen() {
  // useSearchParams needs a boundary in a static export.
  return (
    <Suspense fallback={null}>
      <PlDetailContent />
    </Suspense>
  );
}

/**
 * P&L Detail (docs/parity/pl-detail.md, gl-node 0.7.0): every income and
 * expense line of the period in one table, by account as the Profit and
 * Loss nests them, each account's lines oldest first with their running
 * total from the period's start, then *Total for* it, gl-node's own
 * figure. One request for most periods; past that, the next lines follow.
 */
function PlDetailContent() {
  const searchParameters = useSearchParams();
  const { active } = useCompanies();
  const parameters = new URLSearchParams(searchParameters.toString());
  const filter = readPeriodFilter(parameters);
  const datesQuery = periodQuery(filter);
  const chosen = parameters.get("account") ?? ALL_ACCOUNTS;
  const query = joinParameters(datesQuery, accountQuery(chosen));
  const openTxid = parameters.get("txid");
  const range = { from: filter.range.from ?? EARLIEST_DATE, to: filter.range.to ?? LATEST_DATE };
  const asked: Asked = { range, dateLine: formatDateRange(filter.range.from, filter.range.to) };

  const first = useLedgerQueries([{ operation: PlDetailDocument.toString(), variables: { ...range, limit: FIRST_LIMIT } }], asked);
  const firstAnswer = first.data === null ? null : (first.data[0] as PlDetailQuery);
  // The answer shown is for the period it was asked with: while a new one loads, the last stays, with its own next lines.
  const shownAsked = first.askedWith ?? asked;
  const pages = firstAnswer
    ? morePages({ Income: { loaded: firstAnswer.income.rows.length, total: firstAnswer.income.total }, Expenses: { loaded: firstAnswer.expenses.rows.length, total: firstAnswer.expenses.total } })
    : [];
  const moreAsked: MoreLinesAsked = { from: shownAsked.range.from, to: shownAsked.range.to, pages };
  const more = useLedgerLoad(loadMoreLines, JSON.stringify(moreAsked));
  const loadingMore = pages.length > 0 && more.data === null && more.error === null;

  const names = accountNames(firstAnswer?.accounts ?? []);
  const report = firstAnswer ? plDetailReport(firstAnswer.incomeStatement, joinLines({ Income: firstAnswer.income.rows, Expenses: firstAnswer.expenses.rows }, pages.length > 0 ? more.data : null), accountTypes(firstAnswer.accounts), names) : null;
  // An account the report doesn't show is no filter: every account, as the old app.
  const found = report && chosen !== ALL_ACCOUNTS ? findAccount(report, chosen) : null;
  const account = report === null ? (chosen === ALL_ACCOUNTS ? null : chosen) : (found?.account.name ?? null);
  const collapsed = useCollapsedNames();
  const rows = report ? detailRows(report, account, collapsed.names) : [];
  const shownLines = report ? lineCount(found ? [found.account] : report.sections.flatMap((section) => section.accounts)) : 0;
  const choices = report ? accountChoices(report, names) : account ? [{ value: account, label: accountTitle(account, names) }] : [];

  // A failure of the next lines fails the report: no screen shows part of an answer.
  const answer: LedgerQueryState<unknown, unknown> = { ...first, error: first.error ?? (pages.length > 0 ? more.error : null), retry: first.error !== null ? first.retry : more.retry };

  return (
    <ReportFrame
      report="pl-detail"
      title="P&L Detail"
      heading={account ? `P&L Detail — ${accountTitle(account, names)}` : "P&L Detail"}
      query={datesQuery}
      companyLabel={active?.label ?? ""}
      dateLine={shownAsked.dateLine}
      receivedAt={first.receivedAt}
      updating={first.loading && report !== null}
      treeControls={report ? { onExpandAll: collapsed.expandAll, onCollapseAll: () => collapsed.collapse(collapsibleKeys(report)) } : null}
      wide
      after={
        loadingMore && answer.error === null ? (
          <p role="status" className="mt-3 text-center text-xs text-[var(--color-icon-secondary)]">
            Loading more lines…
          </p>
        ) : null
      }
      filters={
        <>
          <PeriodFilters filter={filter} onChange={(next) => replaceReportQuery(PATH, joinParameters(periodQuery(next), accountQuery(chosen)))} />
          <FilterSelect label="Account" value={account ?? ALL_ACCOUNTS} options={[{ value: ALL_ACCOUNTS, label: "All accounts" }, ...choices]} onChange={(next) => replaceReportQuery(PATH, joinParameters(datesQuery, accountQuery(next)))} width="w-64" />
        </>
      }
    >
      <ReportBody
        columnCount={2}
        answer={answer}
        nodeUrl={active?.nodeUrl ?? ""}
        roundedNote={report !== null && !report.exact ? "The node rounded some figures once, so the totals it would add up are left out: adding rounded figures up could be off. Each account's total and Net Income are the node's own." : null}
      >
        {report === null ? null : shownLines === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--color-text-disabled)]">No income or expense activity in this period.</p>
        ) : (
          <PlDetailTable rows={rows} names={names} onToggle={collapsed.toggle} onOpen={(txid) => replaceReportQuery(PATH, joinParameters(query, `txid=${encodeURIComponent(txid)}`))} />
        )}
      </ReportBody>
      {openTxid !== null ? <TransactionDialog txid={openTxid} entry={null} rangeLoaded names={names} nodeUrl={active?.nodeUrl ?? ""} onClose={() => replaceReportQuery(PATH, query)} /> : null}
    </ReportFrame>
  );
}
