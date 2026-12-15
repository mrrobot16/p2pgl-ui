"use client";

import { useState } from "react";

import { BankSelectionBar, Pager } from "@/components/banking/bank-inbox-parts";
import { rowName } from "@/components/banking/pending-table";
import { useRestoreAction } from "@/components/banking/use-restore-action";
import { Checkbox } from "@/components/ui/checkbox";
import { COLUMN_LINES, useColumnResize } from "@/components/ui/column-resize";
import { Skeleton } from "@/components/ui/skeleton";
import { RetryButton } from "@/components/ui/retry-button";
import { BAR_BUTTON } from "@/components/ui/selection-bar";
import { withSelection } from "@/hooks/use-ticked-rows";
import type { BankCard } from "@/lib/banking/banks";
import { bankPage, excludedRows, matching, type ExcludedRow, type InboxEntry } from "@/lib/banking/inbox";
import { loadExcluded, type ExcludedEntry } from "@/lib/banking/inbox-pages";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { useLedgerLoad, type LedgerLoad } from "@/lib/gl-node/use-ledger-load";
import { formatAmount } from "@/lib/money/format-amount";
import { formatShortDate } from "@/lib/reports/dates";

// Headings stay on one line; the table scrolls sideways before a column gets too narrow for its heading.
const HEADER_CELL = "relative h-11 overflow-hidden text-ellipsis whitespace-nowrap px-3 text-left text-sm font-semibold text-[var(--color-text-global)]";
// The select-all checkbox's heading: never resized, so nothing to cut off.
const CHECKBOX_HEADER = "h-11 px-3 text-left";
const CELL = "px-3 py-2 align-middle text-sm text-[var(--color-text-primary)]";

const loadExcludedOf: LedgerLoad<ExcludedEntry[]> = (send, asked) => loadExcluded(send, asked);

type ExcludedTableProperties = {
  rows: readonly ExcludedRow[];
  selected: ReadonlySet<string>;
  busy: boolean;
  /** None for a key `me` doesn't let restore: no *Undo* and no checkboxes. */
  onUndo?: (transactionIds: string[]) => void;
  onSelect: (transactionIds: string[], checked: boolean) => void;
};

/** QuickBooks' Excluded columns: checkbox, Date, Bank description, Amount, Action. */
function ExcludedTable({ rows, selected, busy, onUndo, onSelect }: ExcludedTableProperties) {
  // A row gl-node kept no details of can't be restored (`NO_DETAILS`), so it can't be selected either.
  const ids = rows.flatMap((row) => (row.entry ? [row.transactionId] : []));
  const allSelected = ids.length > 0 && ids.every((transactionId) => selected.has(transactionId));
  const someSelected = ids.some((transactionId) => selected.has(transactionId));
  // Each heading's right edge resizes its column; Bank description takes what's left. Without Undo there's
  // no checkbox column, so the columns count from Date.
  const first = onUndo ? 1 : 0;
  const columns = useColumnResize(onUndo ? "bank-excluded" : "bank-excluded-read", first + (onUndo ? 4 : 3), first + 1);
  return (
    <table style={columns.tableStyle} className={`${COLUMN_LINES} w-full min-w-[720px] table-fixed border-collapse`}>
      <colgroup>
        {onUndo ? <col className="w-10" style={columns.columnStyle(0)} /> : null}
        <col className="w-[7.5rem]" style={columns.columnStyle(first)} />
        <col style={columns.columnStyle(first + 1)} />
        <col className="w-32" style={columns.columnStyle(first + 2)} />
        {onUndo ? <col className="w-28" style={columns.columnStyle(first + 3)} /> : null}
      </colgroup>
      <thead className="bg-[var(--color-container-background-secondary)]">
        <tr>
          {onUndo ? (
            <th className={CHECKBOX_HEADER}>
              <Checkbox aria-label="Select all on this page" checked={allSelected} indeterminate={someSelected && !allSelected} onChange={(event) => onSelect(ids, event.target.checked)} />
            </th>
          ) : null}
          <th className={HEADER_CELL}>
            Date
            {columns.handle(first + 0, "Date")}
          </th>
          <th className={HEADER_CELL}>
            Bank description
            {columns.handle(first + 1, "Bank description")}
          </th>
          <th className={`${HEADER_CELL} text-right`}>
            Amount
            {columns.handle(first + 2, "Amount")}
          </th>
          {onUndo ? <th className={`${HEADER_CELL} text-right`}>
            Action
            {columns.handle(first + 3, "Action")}
          </th> : null}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ transactionId, entry }) => (
          <tr key={transactionId} className="border-t border-[var(--color-table-divider)] hover:bg-[var(--color-table-row-hover)]">
            {onUndo ? (
              <td className={CELL}>
                {entry ? <Checkbox aria-label={`Select ${rowName(entry)}`} checked={selected.has(transactionId)} onChange={(event) => onSelect([transactionId], event.target.checked)} /> : null}
              </td>
            ) : null}
            <td className={`${CELL} whitespace-nowrap`}>{entry ? formatShortDate(entry.date) : "—"}</td>
            <td className={CELL}>
              {entry ? (
                <>
                  <span className="block truncate text-[var(--color-text-global)]">{entry.payee ?? entry.description}</span>
                  {entry.description ? <span className="block truncate text-xs uppercase text-[var(--color-negative)]">{entry.description}</span> : null}
                </>
              ) : (
                "—"
              )}
            </td>
            {/* Signed as the bank gave it: money out negative. */}
            <td className={`${CELL} text-right tabular-nums`}>{entry ? formatAmount(entry.amount) : "—"}</td>
            {onUndo ? (
              <td className={`${CELL} text-right`}>
                {entry ? (
                  <button type="button" disabled={busy} onClick={() => onUndo([transactionId])} aria-label={`Undo ${rowName(entry)}`} className="text-sm font-semibold text-[var(--color-link-text)] hover:underline disabled:opacity-50">
                    Undo
                  </button>
                ) : null}
              </td>
            ) : null}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

type ExcludedTabProperties = {
  card: BankCard;
  search: string;
  page: number;
  onPage: (page: number) => void;
  /** Whether `me` lets the key restore them (`restoreBankTransactions`). */
  canUndo: boolean;
  /** Reloads the screen: what's restored waits in Pending again. */
  onChanged: () => void;
};

/**
 * The Excluded tab (docs/parity/bank-transactions.md, gl-node 0.7.0): the
 * selected account's excluded transactions, the latest excluded first,
 * loaded when the tab opens; *Undo* puts one back in Pending, on its row or
 * for the selection.
 */
export function ExcludedTab({ card, search, page, onPage, canUndo, onChanged }: ExcludedTabProperties) {
  const { active } = useCompanies();
  const loaded = useLedgerLoad(loadExcludedOf, JSON.stringify({ itemId: card.itemId, accountId: card.accountId }));
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  // Transactions moved back leave the list at once, not when the reload comes in.
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const restore = useRestoreAction(
    () => {
      onChanged();
      loaded.retry();
    },
    (left) => {
      setGone((current) => new Set([...current, ...left]));
      setSelected((current) => new Set([...current].filter((transactionId) => !left.includes(transactionId))));
    }
  );

  if (loaded.error !== null) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 py-6 text-sm text-[var(--color-negative)]">
        {connectionErrorMessage(loaded.error, active?.nodeUrl ?? "")}
        <RetryButton error={loaded.error} onRetry={loaded.retry} />
      </div>
    );
  }
  if (loaded.data === null) return <Skeleton className="h-40 w-full rounded" />;

  const rows = matching(
    excludedRows(loaded.data).filter((row) => !gone.has(row.transactionId)),
    search,
    "all"
  );
  const shown = bankPage(rows, page);
  const selectedEntries = rows.flatMap((row): InboxEntry[] => (row.entry && selected.has(row.transactionId) ? [row.entry] : []));

  async function undo(transactionIds: readonly string[]) {
    setBusy(true);
    try {
      await restore(transactionIds);
    } finally {
      setBusy(false);
    }
  }

  if (rows.length === 0) return <p className="py-6 text-sm text-[var(--color-text-primary)]">No excluded transactions.</p>;
  return (
    <>
      <div className="mb-3 flex">
        <Pager range={shown.range} page={shown.page} pageCount={shown.pageCount} onPage={onPage} />
      </div>
      <div className="overflow-x-auto">
        <ExcludedTable
          rows={shown.rows}
          selected={selected}
          busy={busy}
          onUndo={canUndo ? (transactionIds) => void undo(transactionIds) : undefined}
          onSelect={(transactionIds, checked) => setSelected((current) => withSelection(current, transactionIds, checked))}
        />
      </div>
      <BankSelectionBar entries={selectedEntries} onClear={() => setSelected(new Set())}>
        <button type="button" disabled={busy} onClick={() => void undo(selectedEntries.map((entry) => entry.transactionId))} className={BAR_BUTTON}>
          Undo
        </button>
      </BankSelectionBar>
    </>
  );
}
