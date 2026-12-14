"use client";

import { BankChangeBadge } from "@/components/transactions/bank-change-badge";
import { COLUMN_LINES, useColumnResize } from "@/components/ui/column-resize";
import { formatAmount } from "@/lib/money/format-amount";
import { formatShortDate } from "@/lib/reports/dates";
import { spentAndReceived, type PostedRow } from "@/lib/banking/inbox";
import { accountTitle } from "@/lib/transactions/transaction-rows";
import type { AccountNames } from "@/lib/accounts/account-display";

// Headings stay on one line; the table scrolls sideways before a column gets too narrow for its heading.
const HEADER_CELL = "relative h-11 overflow-hidden text-ellipsis whitespace-nowrap px-3 text-left text-sm font-semibold text-[var(--color-text-global)]";
const CELL = "px-3 py-2.5 align-middle text-sm text-[var(--color-text-primary)]";

/**
 * The Posted tab's table (docs/parity/bank-transactions.md): the selected
 * account's entries booked from the bank feed, newest first, each marked
 * when the bank changed or withdrew it since (docs/parity/editing.md, part
 * 1b). *Undo* waits for editing's part 4; *Transaction Posted* shows the
 * date until the register can be linked to.
 */
export function PostedTable({ rows, names }: { rows: readonly PostedRow[]; names: AccountNames }) {
  // Each heading's right edge resizes its column; Bank description takes what's left.
  const columns = useColumnResize("bank-posted", 7, 1);

  // The fixed columns take 888px; the description gets the rest, never under 180px (the table's minimum
  // width): all of it fits a 1280px window, and a narrower one scrolls the table sideways.
  return (
    <table style={columns.tableStyle} className={`${COLUMN_LINES} w-full min-w-[1068px] table-fixed border-collapse`}>
      <colgroup>
        <col className="w-[7.5rem]" style={columns.columnStyle(0)} />
        <col  style={columns.columnStyle(1)} />
        <col className="w-28" style={columns.columnStyle(2)} />
        <col className="w-28" style={columns.columnStyle(3)} />
        <col className="w-40" style={columns.columnStyle(4)} />
        <col className="w-56" style={columns.columnStyle(5)} />
        <col className="w-40" style={columns.columnStyle(6)} />
      </colgroup>
      <thead className="bg-[var(--color-container-background-secondary)]">
        <tr>
          <th className={HEADER_CELL}>
            Date
            {columns.handle(0, "Date")}
          </th>
          <th className={HEADER_CELL}>
            Bank description
            {columns.handle(1, "Bank description")}
          </th>
          <th className={`${HEADER_CELL} text-right`}>
            Spent
            {columns.handle(2, "Spent")}
          </th>
          <th className={`${HEADER_CELL} text-right`}>
            Received
            {columns.handle(3, "Received")}
          </th>
          <th className={HEADER_CELL}>
            From/To
            {columns.handle(4, "From/To")}
          </th>
          <th className={HEADER_CELL}>
            Match/Category
            {columns.handle(5, "Match/Category")}
          </th>
          <th className={HEADER_CELL}>
            Transaction Posted
            {columns.handle(6, "Transaction Posted")}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          // The bank side's posting, as the feed wrote it for a bank account and a card alike: money out is negative.
          const amounts = row.amount.map((amount) => spentAndReceived(amount));
          return (
            <tr key={row.txid} className="border-t border-[var(--color-table-divider)] hover:bg-[var(--color-table-row-hover)]">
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
              <td className={`${CELL} truncate`}>{row.other ? accountTitle(row.other, names) : "Split"}</td>
              <td className={`${CELL} whitespace-nowrap`}>{formatShortDate(row.date)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
