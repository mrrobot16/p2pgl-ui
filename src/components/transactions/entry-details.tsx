"use client";

import Big from "big.js";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { COLUMN_LINES, useColumnResize } from "@/components/ui/column-resize";
import type { AccountNames } from "@/lib/accounts/account-display";
import { useAllows } from "@/lib/companies/use-key-holder";
import { formatAmount } from "@/lib/money/format-amount";
import { formatShortDate } from "@/lib/reports/dates";
import { entryReference, lineMemo } from "@/lib/transactions/entry-metadata";
import { reversibility } from "@/lib/transactions/reverse-entry";
import { accountTitle, needsReview, type TransactionEntry } from "@/lib/transactions/transaction-rows";

const CELL = "px-3 py-1.5 text-[var(--color-text-primary)]";
const HEADING = `${CELL} relative overflow-hidden text-ellipsis whitespace-nowrap font-medium`;

type Posting = TransactionEntry["postings"][number];

/** A posting's amount as written, with its cost and price after it (`10 AAPL {150.00 USD} @ 152.00 USD`). */
function postingText(posting: Posting, amount: Posting["amount"]): string {
  const parts = [formatAmount(amount)];
  if (posting.cost) parts.push(`{${formatAmount(posting.cost)}}`);
  if (posting.price) parts.push(`@ ${formatAmount(posting.price)}`);
  return parts.join(" ");
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[8rem_1fr] gap-3 py-1 text-sm">
      <dt className="text-[var(--color-icon-secondary)]">{label}</dt>
      <dd className="min-w-0 text-[var(--color-text-global)]">{children}</dd>
    </div>
  );
}

/**
 * *Reverse* (docs/parity/transactions.md, *One transaction*): a journal entry
 * the form can hold, for a key that can enter transactions. It opens the
 * Journal Entry form filled with the opposite entry, saved only by the person.
 */
export function ReverseButton({ entry }: { entry: TransactionEntry }) {
  const router = useRouter();
  const allows = useAllows();
  if (!allows("appendTransaction") || reversibility(entry) !== "reversible") return null;
  return (
    <Button variant="secondary" onClick={() => router.push(`/app/journal?reverse=${entry.txid}`)}>
      Reverse
    </Button>
  );
}

/** One version of an entry, read-only: what gl-node holds of it, and under it what the window offers (`footer`). */
export function EntryDetails({ entry, names, footer = null }: { entry: TransactionEntry; names: AccountNames; footer?: ReactNode }) {
  // Each heading's right edge resizes its column; Account takes what's left.
  const columns = useColumnResize("transaction-details", 3, 0);
  return (
    <>
      {needsReview(entry) ? (
        <Badge variant="warning" className="mb-3">
          Needs review
        </Badge>
      ) : null}
      <dl className="mb-4">
        <Detail label="Date">{formatShortDate(entry.date)}</Detail>
        {entryReference(entry.metadata) !== "" ? <Detail label="No.">{entryReference(entry.metadata)}</Detail> : null}
        <Detail label="Payee">{entry.payee || "—"}</Detail>
        <Detail label="Description">{entry.narration || "—"}</Detail>
        {entry.tags.length > 0 ? <Detail label="Tags">{entry.tags.map((tag) => `#${tag}`).join(" ")}</Detail> : null}
        {entry.links.length > 0 ? <Detail label="Links">{entry.links.map((link) => `^${link}`).join(" ")}</Detail> : null}
        <Detail label="Entered by">{entry.enteredBy || "—"}</Detail>
        <Detail label="Transaction ID">
          <span className="break-all font-mono text-xs">{entry.txid}</span>
        </Detail>
      </dl>
      <table style={columns.tableStyle} className={`${COLUMN_LINES} w-full border-collapse text-sm`}>
        <colgroup>
          <col style={columns.columnStyle(0)} />
          <col style={columns.columnStyle(1)} />
          <col style={columns.columnStyle(2)} />
        </colgroup>
        <thead>
          <tr className="border-y border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)]">
            <th className={`${HEADING} text-left`}>
              Account
              {columns.handle(0, "Account")}
            </th>
            <th className={`${HEADING} text-right`}>
              Debit
              {columns.handle(1, "Debit")}
            </th>
            <th className={`${HEADING} text-right`}>
              Credit
              {columns.handle(2, "Credit")}
            </th>
          </tr>
        </thead>
        <tbody>
          {entry.postings.map((posting, index) => {
            const debit = new Big(posting.amount.number).gte(0);
            const shown = postingText(posting, debit ? posting.amount : { number: new Big(posting.amount.number).abs().toFixed(), currency: posting.amount.currency });
            return (
              <tr key={index} className="border-b border-[var(--color-container-background-secondary)]">
                <td className={CELL}>
                  {accountTitle(posting.account, names)}
                  {/* A split line's own description (docs/parity/bank-transactions.md, *Split*). */}
                  {lineMemo(posting.metadata) !== "" ? <span className="block break-words text-xs text-[var(--color-icon-secondary)]">{lineMemo(posting.metadata)}</span> : null}
                </td>
                <td className={`${CELL} whitespace-nowrap text-right tabular-nums`}>{debit ? shown : ""}</td>
                <td className={`${CELL} whitespace-nowrap text-right tabular-nums`}>{debit ? "" : shown}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {footer}
    </>
  );
}
