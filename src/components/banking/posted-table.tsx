"use client";

import { BankChangeBadge } from "@/components/transactions/bank-change-badge";
import { Checkbox } from "@/components/ui/checkbox";
import { COLUMN_LINES, useColumnResize } from "@/components/ui/column-resize";
import { formatAmount } from "@/lib/money/format-amount";
import { formatShortDate } from "@/lib/reports/dates";
import type { AccountNames } from "@/lib/accounts/account-display";
import { postedRowName, spentAndReceived, type PostedRow } from "@/lib/banking/inbox";
import { projectName, type Project } from "@/lib/projects/projects";
import { accountTitle } from "@/lib/transactions/transaction-rows";

// Headings stay on one line; the table scrolls sideways before a column gets too narrow for its heading.
const HEADER_CELL = "relative h-11 overflow-hidden text-ellipsis whitespace-nowrap px-3 text-left text-sm font-semibold text-[var(--color-text-global)]";
const CELL = "px-3 py-2.5 align-middle text-sm text-[var(--color-text-primary)]";

type PostedTableProperties = {
  rows: readonly PostedRow[];
  names: AccountNames;
  /** The company's projects, for the name of one a row's lines carry; null until they're in (its id shows till then). */
  projects: readonly Project[] | null;
  selected: ReadonlySet<string>;
  busy: boolean;
  /** None for a key `me` doesn't let delete: no *Undo* and no checkboxes. */
  onUndo?: (row: PostedRow) => void;
  onSelect: (txids: string[], checked: boolean) => void;
};

/**
 * The Posted tab's table (docs/parity/bank-transactions.md), in QuickBooks'
 * order: the selected account's entries booked from the bank feed, newest
 * first, each marked when the bank changed or withdrew it since
 * (docs/parity/editing.md, part 1b), with a checkbox and *Undo* (part 4).
 * Under its category a row names the projects its lines carry
 * (docs/parity/projects.md, part 5).
 * *Transaction Posted* shows the date until the register can be linked to.
 */
export function PostedTable({ rows, names, projects, selected, busy, onUndo, onSelect }: PostedTableProperties) {
  const txids = rows.map((row) => row.txid);
  const allSelected = txids.length > 0 && txids.every((txid) => selected.has(txid));
  const someSelected = txids.some((txid) => selected.has(txid));
  // Each heading's right edge resizes its column; Bank description takes what's left. Without Undo there's
  // no checkbox column, so the columns count from Date.
  const first = onUndo ? 1 : 0;
  const columns = useColumnResize(onUndo ? "bank-posted" : "bank-posted-read", onUndo ? 9 : 7, first + 1);

  // The fixed columns take 888px (904 with Undo); the description gets the rest, never under 180px (164), the
  // table's minimum width: all of it fits a 1280px window, and a narrower one scrolls the table sideways.
  return (
    <table style={columns.tableStyle} className={`${COLUMN_LINES} w-full min-w-[1068px] table-fixed border-collapse`}>
      <colgroup>
        {onUndo ? <col className="w-10" style={columns.columnStyle(0)} /> : null}
        <col className={onUndo ? "w-28" : "w-[7.5rem]"} style={columns.columnStyle(first)} />
        <col style={columns.columnStyle(first + 1)} />
        <col className="w-28" style={columns.columnStyle(first + 2)} />
        <col className="w-28" style={columns.columnStyle(first + 3)} />
        <col className={onUndo ? "w-[8.5rem]" : "w-40"} style={columns.columnStyle(first + 4)} />
        <col className={onUndo ? "w-[9.5rem]" : "w-56"} style={columns.columnStyle(first + 5)} />
        <col className="w-40" style={columns.columnStyle(first + 6)} />
        {onUndo ? <col className="w-20" style={columns.columnStyle(first + 7)} /> : null}
      </colgroup>
      <thead className="bg-[var(--color-container-background-secondary)]">
        <tr>
          {onUndo ? (
            <th className="h-11 px-3 text-left">
              <Checkbox aria-label="Select all on this page" checked={allSelected} indeterminate={someSelected && !allSelected} onChange={(event) => onSelect(txids, event.target.checked)} />
            </th>
          ) : null}
          <th className={HEADER_CELL}>
            Date
            {columns.handle(first, "Date")}
          </th>
          <th className={HEADER_CELL}>
            Bank description
            {columns.handle(first + 1, "Bank description")}
          </th>
          <th className={`${HEADER_CELL} text-right`}>
            Spent
            {columns.handle(first + 2, "Spent")}
          </th>
          <th className={`${HEADER_CELL} text-right`}>
            Received
            {columns.handle(first + 3, "Received")}
          </th>
          <th className={HEADER_CELL}>
            From/To
            {columns.handle(first + 4, "From/To")}
          </th>
          <th className={HEADER_CELL}>
            Match/Category
            {columns.handle(first + 5, "Match/Category")}
          </th>
          <th className={HEADER_CELL}>
            Transaction Posted
            {columns.handle(first + 6, "Transaction Posted")}
          </th>
          {onUndo ? (
            <th className={`${HEADER_CELL} text-right`}>
              Action
              {columns.handle(first + 7, "Action")}
            </th>
          ) : null}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          // The bank side's posting, as the feed wrote it for a bank account and a card alike: money out is negative.
          const amounts = row.amount.map((amount) => spentAndReceived(amount));
          return (
            <tr key={row.txid} className="border-t border-[var(--color-table-divider)] hover:bg-[var(--color-table-row-hover)]">
              {onUndo ? (
                <td className={CELL}>
                  <Checkbox aria-label={`Select ${postedRowName(row)}`} checked={selected.has(row.txid)} onChange={(event) => onSelect([row.txid], event.target.checked)} />
                </td>
              ) : null}
              <td className={`${CELL} whitespace-nowrap`}>{formatShortDate(row.date)}</td>
              <td className={`${CELL} text-[var(--color-text-global)]`}>
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate">{row.description ?? row.payee}</span>
                  {row.bankChange ? <BankChangeBadge change={row.bankChange} className="inline-flex shrink-0" /> : null}
                </span>
              </td>
              <td className={`${CELL} text-right tabular-nums`}>
                {amounts.map(({ spent }, index) => (spent ? <span key={index} className="block">{formatAmount(spent)}</span> : null))}
              </td>
              <td className={`${CELL} text-right tabular-nums`}>
                {amounts.map(({ received }, index) => (received ? <span key={index} className="block">{formatAmount(received)}</span> : null))}
              </td>
              <td className={`${CELL} truncate`}>{row.payee}</td>
              <td className={CELL}>
                <span className="block truncate">{row.other ? accountTitle(row.other, names) : "Split"}</span>
                {row.projects.length > 0 ? (
                  <span className="mt-1 block truncate text-xs text-[var(--color-icon-secondary)]">
                    {`${row.projects.length === 1 ? "Project" : "Projects"}: ${row.projects.map((project) => projectName(projects ?? [], project)).join(", ")}`}
                  </span>
                ) : null}
              </td>
              <td className={`${CELL} whitespace-nowrap`}>{formatShortDate(row.date)}</td>
              {onUndo ? (
                <td className={`${CELL} text-right`}>
                  <button type="button" disabled={busy} onClick={() => onUndo(row)} aria-label={`Undo ${postedRowName(row)}`} className="text-sm font-semibold text-[var(--color-link-text)] hover:underline disabled:opacity-50">
                    Undo
                  </button>
                </td>
              ) : null}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
