"use client";

import { formatAmount } from "@/lib/money/format-amount";
import { formatShortDate } from "@/lib/reports/dates";
import { spentAndReceived, type PostedRow } from "@/lib/banking/inbox";
import { accountTitle } from "@/lib/transactions/transaction-rows";

const HEADER_CELL = "h-11 px-3 text-left text-sm font-semibold text-[var(--color-text-global)]";
const CELL = "px-3 py-2.5 align-middle text-sm text-[var(--color-text-primary)]";

/**
 * The Posted tab's table (docs/parity/bank-transactions.md): the selected
 * account's entries booked from the bank feed, newest first. *Undo* waits
 * for corrections; *Transaction Posted* shows the date until the register
 * can be linked to.
 */
export function PostedTable({ rows }: { rows: readonly PostedRow[] }) {
  return (
    <table className="w-full min-w-[900px] table-fixed border-collapse">
      <colgroup>
        <col className="w-[7.5rem]" />
        <col />
        <col className="w-28" />
        <col className="w-28" />
        <col className="w-44" />
        <col className="w-56" />
        <col className="w-36" />
      </colgroup>
      <thead className="bg-[var(--color-container-background-secondary)]">
        <tr>
          <th className={HEADER_CELL}>Date</th>
          <th className={HEADER_CELL}>Bank description</th>
          <th className={`${HEADER_CELL} text-right`}>Spent</th>
          <th className={`${HEADER_CELL} text-right`}>Received</th>
          <th className={HEADER_CELL}>From/To</th>
          <th className={HEADER_CELL}>Match/Category</th>
          <th className={HEADER_CELL}>Transaction Posted</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          // The bank side's posting, as the feed wrote it for a bank account and a card alike: money out is negative.
          const amounts = row.amount.map((amount) => spentAndReceived(amount));
          return (
            <tr key={row.txid} className="border-t border-[var(--color-table-divider)] hover:bg-[var(--color-table-row-hover)]">
              <td className={`${CELL} whitespace-nowrap`}>{formatShortDate(row.date)}</td>
              <td className={`${CELL} truncate text-[var(--color-text-global)]`}>{row.description ?? row.payee}</td>
              <td className={`${CELL} text-right tabular-nums`}>
                {amounts.map(({ spent }, index) => (spent ? <span key={index} className="block">{formatAmount(spent)}</span> : null))}
              </td>
              <td className={`${CELL} text-right tabular-nums`}>
                {amounts.map(({ received }, index) => (received ? <span key={index} className="block">{formatAmount(received)}</span> : null))}
              </td>
              <td className={`${CELL} truncate`}>{row.payee}</td>
              <td className={`${CELL} truncate`}>{row.other ? accountTitle(row.other) : "Split"}</td>
              <td className={`${CELL} whitespace-nowrap`}>{formatShortDate(row.date)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
