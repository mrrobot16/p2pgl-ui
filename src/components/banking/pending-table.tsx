"use client";

import { ChevronDown, X } from "lucide-react";
import { Fragment, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { InputField } from "@/components/ui/input-field";
import { Select } from "@/components/ui/select";
import { spentAndReceived, type InboxDraft, type InboxEntry } from "@/lib/banking/inbox";
import { rowCategories, type InboxCategory } from "@/lib/banking/inbox-categories";
import { formatAmount } from "@/lib/money/format-amount";
import { formatShortDate } from "@/lib/reports/dates";

const HEADER_CELL = "h-11 px-3 text-left text-sm font-semibold text-[var(--color-text-global)]";
const CELL = "px-3 py-2 align-middle text-sm text-[var(--color-text-primary)]";

/** How a waiting transaction is named where several are side by side: its date and who it was with. */
export function rowName(entry: InboxEntry): string {
  return `${formatShortDate(entry.date)} ${entry.payee ?? entry.description ?? ""}`.trim();
}

type PendingTableProperties = {
  entries: readonly InboxEntry[];
  drafts: Readonly<Record<string, InboxDraft>>;
  categories: readonly InboxCategory[];
  selected: ReadonlySet<string>;
  expanded: string | null;
  busy: boolean;
  onSelect: (transactionIds: string[], selected: boolean) => void;
  onExpand: (transactionId: string | null) => void;
  onDraft: (transactionId: string, patch: Partial<InboxDraft>) => void;
  onPost: (entry: InboxEntry) => void;
  onExclude: (entry: InboxEntry) => void;
  /** The account's name and its bank's, for the detail form's *Bank account*. */
  bankAccountLabel: string;
};

/**
 * The Pending tab's table (docs/parity/bank-transactions.md): a waiting
 * transaction per row, oldest first, its category chosen in place and
 * *Post*ed or excluded; a row's description opens its detail form below
 * it, with the memo sent as the entry's narration. An account that opens
 * after the row's date is greyed in that row's lists.
 */
export function PendingTable({ entries, drafts, categories, selected, expanded, busy, onSelect, onExpand, onDraft, onPost, onExclude, bankAccountLabel }: PendingTableProperties) {
  const ids = entries.map((entry) => entry.transactionId);
  const allSelected = ids.length > 0 && ids.every((transactionId) => selected.has(transactionId));
  const someSelected = ids.some((transactionId) => selected.has(transactionId));

  return (
    <table className="w-full min-w-[960px] table-fixed border-collapse">
      <colgroup>
        <col className="w-10" />
        <col className="w-[7.5rem]" />
        <col />
        <col className="w-28" />
        <col className="w-28" />
        <col className="w-44" />
        <col className="w-64" />
        <col className="w-32" />
      </colgroup>
      <thead className="bg-[var(--color-container-background-secondary)]">
        <tr>
          <th className={HEADER_CELL}>
            <Checkbox aria-label="Select all on this page" checked={allSelected} indeterminate={someSelected && !allSelected} onChange={(event) => onSelect(ids, event.target.checked)} />
          </th>
          <th className={HEADER_CELL}>Date</th>
          <th className={HEADER_CELL}>Bank description</th>
          <th className={`${HEADER_CELL} text-right`}>Spent</th>
          <th className={`${HEADER_CELL} text-right`}>Received</th>
          <th className={HEADER_CELL}>From/To</th>
          <th className={HEADER_CELL}>Match/Categorize</th>
          <th className={`${HEADER_CELL} text-right`}>Action</th>
        </tr>
      </thead>
      <tbody>
        {entries.map((entry) => {
          const draft = drafts[entry.transactionId];
          const { spent, received } = spentAndReceived(entry.amount);
          const open = expanded === entry.transactionId;
          const name = rowName(entry);
          const options = rowCategories(categories, entry.date);
          return (
            <Fragment key={entry.transactionId}>
              <tr className={`border-t border-[var(--color-table-divider)] ${open ? "bg-[var(--color-container-background-accent)]" : "hover:bg-[var(--color-table-row-hover)]"}`}>
                <td className={CELL}>
                  <Checkbox aria-label={`Select ${name}`} checked={selected.has(entry.transactionId)} onChange={(event) => onSelect([entry.transactionId], event.target.checked)} />
                </td>
                <td className={`${CELL} whitespace-nowrap`}>{formatShortDate(entry.date)}</td>
                <td className={CELL}>
                  <button type="button" onClick={() => onExpand(open ? null : entry.transactionId)} aria-expanded={open} className="block w-full min-w-0 text-left">
                    <span className="block truncate text-[var(--color-text-global)]">{entry.payee ?? entry.description}</span>
                    {entry.description ? <span className="block truncate text-xs uppercase text-[var(--color-negative)]">{entry.description}</span> : null}
                  </button>
                </td>
                <td className={`${CELL} text-right tabular-nums`}>{spent ? formatAmount(spent) : ""}</td>
                <td className={`${CELL} text-right tabular-nums`}>{received ? formatAmount(received) : ""}</td>
                <td className={`${CELL} truncate`}>{entry.payee}</td>
                <td className={CELL}>
                  <Select
                    value={draft?.account ?? ""}
                    onChange={(account) => onDraft(entry.transactionId, { account })}
                    options={options}
                    placeholder="Select a category"
                    size="sm"
                    allowCustomValue={false}
                    inputAttributes={{ "aria-label": `Category, ${name}` }}
                  />
                </td>
                <td className={`${CELL} text-right`}>
                  <div className="flex items-center justify-end gap-1">
                    <button type="button" disabled={busy} onClick={() => onPost(entry)} aria-label={`Post ${name}`} className="text-sm font-semibold text-[var(--color-link-text)] hover:underline disabled:opacity-50">
                      Post
                    </button>
                    <DropdownMenu
                      align="right"
                      items={[{ label: "Exclude", onSelect: () => onExclude(entry), disabled: busy }]}
                      trigger={(attributes) => (
                        <button type="button" {...attributes} aria-label={`More actions, ${name}`} className="rounded p-1 text-[var(--color-icon-secondary)] hover:text-[var(--color-text-global)]">
                          <ChevronDown className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    />
                  </div>
                </td>
              </tr>
              {open ? (
                <tr className="bg-[var(--color-container-background-accent)]">
                  <td colSpan={8} className="px-6 pb-5 pt-2">
                    <div role="group" aria-label={`Details, ${name}`} className="relative grid grid-cols-[repeat(4,minmax(0,1fr))] gap-x-6 gap-y-4 pr-8">
                      <button type="button" onClick={() => onExpand(null)} aria-label="Close details" className="absolute right-0 top-0 rounded p-1 text-[var(--color-icon-secondary)] hover:text-[var(--color-text-global)]">
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <Detail label="Bank account">{bankAccountLabel}</Detail>
                      <Detail label="Date">{formatShortDate(entry.date)}</Detail>
                      <div className="col-span-2">
                        <Detail label="Full bank description">{entry.description ?? "—"}</Detail>
                      </div>
                      <div className="col-span-2">
                        <Select
                          label="Category"
                          value={draft?.account ?? ""}
                          onChange={(account) => onDraft(entry.transactionId, { account })}
                          options={options}
                          placeholder="Select a category"
                          size="sm"
                          allowCustomValue={false}
                        />
                      </div>
                      <div className="col-span-2">
                        <InputField label="Memo" size="sm" value={draft?.memo ?? ""} onChange={(event) => onDraft(entry.transactionId, { memo: event.target.value })} />
                      </div>
                      <div className="col-span-4 flex justify-end gap-2">
                        <Button variant="secondary" size="sm" disabled={busy} onClick={() => onExclude(entry)}>
                          Exclude
                        </Button>
                        <Button variant="primary" size="sm" disabled={busy} onClick={() => onPost(entry)}>
                          Post
                        </Button>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : null}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 text-sm">
      <p className="mb-1 text-xs text-[var(--color-icon-secondary)]">{label}</p>
      <p className="truncate text-[var(--color-text-global)]">{children}</p>
    </div>
  );
}
