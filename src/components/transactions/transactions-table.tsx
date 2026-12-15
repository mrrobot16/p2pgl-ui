"use client";

import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { RetryButton } from "@/components/ui/retry-button";
import { Skeleton } from "@/components/ui/skeleton";
import type { AccountNames } from "@/lib/accounts/account-display";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { formatAmount } from "@/lib/money/format-amount";
import { formatShortDate } from "@/lib/reports/dates";
import { entryReference } from "@/lib/transactions/entry-metadata";
import { accountTitle, entryAmount, needsReview, type ListedEntry } from "@/lib/transactions/transaction-rows";

// What the Transactions list and its *Deleted* share: an entry's cells, the pager, and the body while it loads or fails.

export const HEADER_CELL = "relative h-12 overflow-hidden text-ellipsis whitespace-nowrap px-[10px] py-0 text-left text-[15px] font-semibold";
export const CELL = "px-[10px] py-2 align-top text-sm leading-[21px]";
export const ROW = "cursor-pointer border-t border-[var(--color-table-divider)] hover:bg-[var(--color-table-row-hover)]";
const ACCOUNT_LINES = 3;
const SKELETON_ROWS = 8;

/** An entry's cells: date (opens it), number, payee, description, accounts and amount. */
export function EntryCells({ entry, names, onOpen }: { entry: ListedEntry; names: AccountNames; onOpen: () => void }) {
  const accounts = entry.postings.map((posting) => accountTitle(posting.account, names));
  const date = formatShortDate(entry.date);
  const reference = entryReference(entry.metadata);
  return (
    <>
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
    </>
  );
}

export function Pager({ label, pageIndex, pageCount, onPage }: { label: string; pageIndex: number; pageCount: number; onPage: (index: number) => void }) {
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

function BodyRow({ columnCount, children }: { columnCount: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={columnCount} className="px-3 py-6 text-center text-sm text-[var(--color-text-primary)]">
        {children}
      </td>
    </tr>
  );
}

type ListBodyProperties = {
  loaded: { data: unknown; error: unknown; retry: () => void };
  columnCount: number;
  /** What's loading, for a screen reader. */
  loadingLabel: string;
  /** Said when nothing matches; null with rows to show. */
  empty: string | null;
  children: ReactNode;
};

/** The table's body: why it couldn't load, its place while it does, that there's nothing, or the rows. */
export function ListBody({ loaded, columnCount, loadingLabel, empty, children }: ListBodyProperties) {
  const { active } = useCompanies();
  if (loaded.error !== null) {
    return (
      <BodyRow columnCount={columnCount}>
        <span role="alert" className="flex flex-col items-center gap-3 text-[var(--color-negative)]">
          {connectionErrorMessage(loaded.error, active?.nodeUrl ?? "")}
          <RetryButton error={loaded.error} onRetry={loaded.retry} />
        </span>
      </BodyRow>
    );
  }
  if (loaded.data === null) {
    return Array.from({ length: SKELETON_ROWS }, (unused, index) => (
      <tr key={index} className="border-t border-[var(--color-table-divider)]" role={index === 0 ? "status" : undefined} aria-label={index === 0 ? loadingLabel : undefined}>
        {Array.from({ length: columnCount }, (unusedCell, cell) => (
          <td key={cell} className={CELL}>
            <Skeleton className="h-3.5 w-3/4 rounded" />
          </td>
        ))}
      </tr>
    ));
  }
  return empty === null ? children : <BodyRow columnCount={columnCount}>{empty}</BodyRow>;
}
