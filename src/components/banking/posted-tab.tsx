"use client";

import { useState } from "react";

import { BankSelectionBar, Pager } from "@/components/banking/bank-inbox-parts";
import { PostedTable } from "@/components/banking/posted-table";
import { useDeleteSeveral } from "@/components/transactions/use-delete-several";
import { RetryButton } from "@/components/ui/retry-button";
import { BAR_BUTTON } from "@/components/ui/selection-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { withSelection } from "@/hooks/use-ticked-rows";
import type { AccountNames } from "@/lib/accounts/account-display";
import type { BankCard } from "@/lib/banking/banks";
import { bankPage, matching, postedRowName, postedRows, type DateFilter, type PostedRow } from "@/lib/banking/inbox";
import { loadFeedEntries, type FeedEntry } from "@/lib/banking/inbox-pages";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { useAllows } from "@/lib/companies/use-key-holder";
import { useLedgerLoad, type LedgerLoad } from "@/lib/gl-node/use-ledger-load";
import type { Project } from "@/lib/projects/projects";
import { NO_POSTED_BANK_CHANGES } from "@/lib/transactions/bank-change";

const loadPosted: LedgerLoad<FeedEntry[]> = (send, asked) => loadFeedEntries(send, asked);

// A bank line of zero, which has no figure: counted, with nothing added.
const NO_AMOUNT = { number: "0", currency: "" };

type PostedTabProperties = {
  card: BankCard;
  names: AccountNames;
  /** The company's projects, to name a row's; null until they're in. */
  projects: readonly Project[] | null;
  search: string;
  dateFilter: DateFilter;
  /** Only the entries the bank changed or withdrew since, as gl-node marks them (`bankChange`). */
  onlyChanged: boolean;
  onShowAll: () => void;
  page: number;
  onPage: (page: number) => void;
};

/**
 * The Posted tab (docs/parity/bank-transactions.md): what the feed booked
 * to the selected account, newest first. *Undo*, on a row or for those
 * ticked, deletes the entry and puts its transaction back in Pending
 * (docs/parity/editing.md, part 4), with no question, for a key that may.
 */
export function PostedTab({ card, names, projects, search, dateFilter, onlyChanged, onShowAll, page, onPage }: PostedTabProperties) {
  const { active } = useCompanies();
  const allows = useAllows();
  const loaded = useLedgerLoad(loadPosted, card.ledgerAccount);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  // What was undone leaves the list at once, not when the next answer comes in without it.
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const several = useDeleteSeveral({
    kind: "undo",
    names,
    onDeleted: (txids) => {
      setGone((current) => new Set([...current, ...txids]));
      setSelected((current) => withSelection(current, txids, false));
    }
  });

  if (loaded.error !== null) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 py-6 text-sm text-[var(--color-negative)]">
        {connectionErrorMessage(loaded.error, active?.nodeUrl ?? "")}
        <RetryButton error={loaded.error} onRetry={loaded.retry} />
      </div>
    );
  }
  if (loaded.data === null) return <Skeleton className="h-40 w-full rounded" />;
  const posted = postedRows(loaded.data, card.ledgerAccount).filter((row) => !gone.has(row.txid));
  const rows = matching(onlyChanged ? posted.filter((row) => row.bankChange !== null) : posted, search, dateFilter);
  const shown = bankPage(rows, page);
  const ticked = rows.filter((row) => selected.has(row.txid));
  const undo = (undone: readonly PostedRow[]) => void several.send(undone.map((row) => ({ txid: row.txid, date: row.date, label: postedRowName(row) })));
  return (
    <>
      {onlyChanged ? (
        <p className="mb-3 flex items-center gap-3 text-sm text-[var(--color-text-primary)]">
          Only the transactions your bank changed.
          <button type="button" onClick={onShowAll} className="font-medium text-[var(--color-link-text)] hover:underline">
            Show all
          </button>
        </p>
      ) : null}
      {rows.length === 0 ? (
        <p className="py-6 text-sm text-[var(--color-text-primary)]">{onlyChanged ? NO_POSTED_BANK_CHANGES : "No posted transactions."}</p>
      ) : (
        <>
          <div className="mb-3 flex">
            <Pager range={shown.range} page={shown.page} pageCount={shown.pageCount} onPage={onPage} />
          </div>
          <div className="overflow-x-auto">
            <PostedTable
              rows={shown.rows}
              names={names}
              projects={projects}
              selected={selected}
              busy={several.sending}
              onUndo={allows("deleteTransactions") ? (row) => undo([row]) : undefined}
              onSelect={(txids, checked) => setSelected((current) => withSelection(current, txids, checked))}
            />
          </div>
        </>
      )}
      <BankSelectionBar entries={ticked.map((row) => ({ amount: row.amount[0] ?? NO_AMOUNT }))} onClear={() => setSelected(new Set())}>
        <button type="button" disabled={several.sending} onClick={() => undo(ticked)} className={BAR_BUTTON}>
          Undo
        </button>
      </BankSelectionBar>
      {several.refused}
    </>
  );
}
