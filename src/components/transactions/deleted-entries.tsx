"use client";

import { useEffect, type ReactNode } from "react";

import { CELL, EntryCells, HEADER_CELL, ListBody, Pager, ROW } from "@/components/transactions/transactions-table";
import { COLUMN_LINES, useColumnResize } from "@/components/ui/column-resize";
import { DeletedEntriesPageDocument } from "@/graphql/generated/ledger/deleted-entries";
import { accountNames, type AccountNames } from "@/lib/accounts/account-display";
import { useLedgerQuery } from "@/lib/gl-node/use-ledger-query";
import { changedBy, changeTime } from "@/lib/transactions/entry-history";
import { ROWS_PER_PAGE, listPage } from "@/lib/transactions/transaction-rows";

const COLUMNS: readonly { heading: string; width: string; right?: boolean }[] = [
  { heading: "Date", width: "9%" },
  { heading: "No.", width: "6%" },
  { heading: "Payee", width: "13%" },
  { heading: "Description", width: "17%" },
  { heading: "Accounts", width: "20%" },
  { heading: "Amount", width: "10%", right: true },
  { heading: "Deleted by", width: "11%" },
  { heading: "Deleted on", width: "14%" }
];

type DeletedEntriesProperties = {
  pageIndex: number;
  onPage: (pageIndex: number) => void;
  onOpen: (txid: string) => void;
  /** The entry's window when the address names one, with this list's account names. */
  entryWindow: (names: AccountNames) => ReactNode;
};

/**
 * *Deleted* in the Transactions list (docs/parity/editing.md, part 4): the
 * deleted entries, the latest deleted first, each as it was, with who
 * deleted it and when; a page of 100 at a time, in one request.
 */
export function DeletedEntries({ pageIndex, onPage, onOpen, entryWindow }: DeletedEntriesProperties) {
  const answer = useLedgerQuery(DeletedEntriesPageDocument, { limit: ROWS_PER_PAGE, offset: pageIndex * ROWS_PER_PAGE });
  const columns = useColumnResize("transactions-deleted", COLUMNS.length, 3);
  const names = accountNames(answer.data?.accounts ?? []);
  const entries = answer.data?.deletedEntries.entries ?? [];
  const page = listPage(answer.data?.deletedEntries.total ?? 0, pageIndex);
  // A page past the end (from an old address) shows the last.
  const lastShown = answer.data !== null && page.pageIndex < pageIndex ? page.pageIndex : null;
  useEffect(() => {
    if (lastShown !== null) onPage(lastShown);
  });

  return (
    <>
      <div className={`overflow-x-auto transition-opacity motion-reduce:transition-none ${answer.loading && answer.data !== null ? "opacity-60" : ""}`} aria-busy={answer.loading}>
        <table style={columns.tableStyle} className={`${COLUMN_LINES} w-full min-w-[1080px] table-fixed border-collapse`}>
          <colgroup>
            {COLUMNS.map((column, index) => (
              <col key={column.heading} style={columns.columnStyle(index, { width: column.width })} />
            ))}
          </colgroup>
          <thead className="text-[var(--color-text-global)]">
            <tr className="border-b border-[var(--color-table-divider-strong)]">
              {COLUMNS.map((column, index) => (
                <th key={column.heading} className={`${HEADER_CELL} ${column.right ? "text-right" : ""}`}>
                  {column.heading}
                  {columns.handle(index, column.heading)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <ListBody loaded={answer} columnCount={COLUMNS.length} loadingLabel="Loading the deleted transactions" empty={entries.length === 0 ? "No deleted transactions." : null}>
              {entries.map(({ transaction, change }) => {
                const open = () => onOpen(transaction.txid);
                return (
                  <tr key={transaction.txid} onClick={open} className={ROW}>
                    <EntryCells entry={transaction} names={names} onOpen={open} />
                    <td className={`${CELL} text-[var(--color-text-global)]`}>{changedBy(change)}</td>
                    <td className={`${CELL} text-[var(--color-text-global)]`}>{changeTime(change.at)}</td>
                  </tr>
                );
              })}
            </ListBody>
          </tbody>
        </table>
      </div>
      {entries.length > 0 ? <Pager label={page.label} pageIndex={page.pageIndex} pageCount={page.pageCount} onPage={onPage} /> : null}
      {entryWindow(names)}
    </>
  );
}
