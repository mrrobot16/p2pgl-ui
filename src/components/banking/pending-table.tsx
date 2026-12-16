"use client";

import { ChevronDown, X } from "lucide-react";
import { Fragment, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { InputField } from "@/components/ui/input-field";
import { COLUMN_LINES, useColumnResize } from "@/components/ui/column-resize";
import { Select } from "@/components/ui/select";
import { spentAndReceived, type InboxDraft, type InboxEntry } from "@/lib/banking/inbox";
import type { InboxCategory } from "@/lib/banking/inbox-categories";
import { optionsWithChosen, rowCategories } from "@/lib/banking/row-categories";
import { formatAmount } from "@/lib/money/format-amount";
import { PROJECT_HINT, projectChoices, projectName, takesProject, type Project } from "@/lib/projects/projects";
import { formatShortDate } from "@/lib/reports/dates";

// Headings stay on one line; the table scrolls sideways before a column gets too narrow for its heading.
const HEADER_CELL = "relative h-11 overflow-hidden text-ellipsis whitespace-nowrap px-3 text-left text-sm font-semibold text-[var(--color-text-global)]";
// The select-all checkbox's heading: never resized, so nothing to cut off.
const CHECKBOX_HEADER = "h-11 px-3 text-left";
const CELL = "px-3 py-2 align-middle text-sm text-[var(--color-text-primary)]";

/** How a waiting transaction is named where several are side by side: its date and who it was with. */
export function rowName(entry: InboxEntry): string {
  return `${formatShortDate(entry.date)} ${entry.payee ?? entry.description ?? ""}`.trim();
}

type PendingTableProperties = {
  entries: readonly InboxEntry[];
  drafts: Readonly<Record<string, InboxDraft>>;
  categories: readonly InboxCategory[];
  /** Whether the key may open an account earlier: one that opens after a row's date can then be chosen (asking first). */
  canOpenEarlier: boolean;
  /** *+ Add new* in a row's *Category*, with the name typed; none for a key that may not open accounts. */
  onAddCategory?: (entry: InboxEntry, name: string) => void;
  /** The company's projects (docs/parity/projects.md, part 4): a row's details offer them for its category's line; null until they're in. */
  projects: readonly Project[] | null;
  /** *+ Add new* in a row's *Project*, with the name typed; none for a key that may not add projects. */
  onAddProject?: (entry: InboxEntry, name: string) => void;
  selected: ReadonlySet<string>;
  expanded: string | null;
  busy: boolean;
  onSelect: (transactionIds: string[], selected: boolean) => void;
  onExpand: (transactionId: string | null) => void;
  onDraft: (transactionId: string, patch: Partial<InboxDraft>) => void;
  onPost: (entry: InboxEntry) => void;
  /** Opens the split window (docs/parity/bank-transactions.md, *Split*). */
  onSplit: (entry: InboxEntry) => void;
  onExclude: (entry: InboxEntry) => void;
  /** The account's name and its bank's, for the detail form's *Bank account*. */
  bankAccountLabel: string;
};

/**
 * The Pending tab's table (docs/parity/bank-transactions.md): a waiting
 * transaction per row, oldest first, its category chosen in place and
 * *Post*ed or excluded; a row's description opens its detail form below
 * it, with the memo sent as the entry's narration and, once the company
 * has projects, the project of an income or expense category. An account
 * that opens after the row's date is greyed in that row's lists.
 */
export function PendingTable({ entries, drafts, categories, canOpenEarlier, onAddCategory, projects, onAddProject, selected, expanded, busy, onSelect, onExpand, onDraft, onPost, onSplit, onExclude, bankAccountLabel }: PendingTableProperties) {
  const ids = entries.map((entry) => entry.transactionId);
  const allSelected = ids.length > 0 && ids.every((transactionId) => selected.has(transactionId));
  const someSelected = ids.some((transactionId) => selected.has(transactionId));

  // Each heading's right edge resizes its column; Bank description takes what's left.
  const columns = useColumnResize("bank-pending", 8, 2);

  // The fixed columns take 864px; the description gets the rest, never under 180px (the table's minimum
  // width): all of it fits a 1280px window, and a narrower one scrolls the table sideways.
  return (
    <table style={columns.tableStyle} className={`${COLUMN_LINES} w-full min-w-[1044px] table-fixed border-collapse`}>
      <colgroup>
        <col className="w-10" style={columns.columnStyle(0)} />
        <col className="w-[7.5rem]" style={columns.columnStyle(1)} />
        <col  style={columns.columnStyle(2)} />
        <col className="w-28" style={columns.columnStyle(3)} />
        <col className="w-28" style={columns.columnStyle(4)} />
        <col className="w-40" style={columns.columnStyle(5)} />
        <col className="w-56" style={columns.columnStyle(6)} />
        <col className="w-24" style={columns.columnStyle(7)} />
      </colgroup>
      <thead className="bg-[var(--color-container-background-secondary)]">
        <tr>
          <th className={CHECKBOX_HEADER}>
            <Checkbox aria-label="Select all on this page" checked={allSelected} indeterminate={someSelected && !allSelected} onChange={(event) => onSelect(ids, event.target.checked)} />
          </th>
          <th className={HEADER_CELL}>
            Date
            {columns.handle(1, "Date")}
          </th>
          <th className={HEADER_CELL}>
            Bank description
            {columns.handle(2, "Bank description")}
          </th>
          <th className={`${HEADER_CELL} text-right`}>
            Spent
            {columns.handle(3, "Spent")}
          </th>
          <th className={`${HEADER_CELL} text-right`}>
            Received
            {columns.handle(4, "Received")}
          </th>
          <th className={HEADER_CELL}>
            From/To
            {columns.handle(5, "From/To")}
          </th>
          <th className={HEADER_CELL}>
            Match/Categorize
            {columns.handle(6, "Match/Categorize")}
          </th>
          <th className={`${HEADER_CELL} text-right`}>
            Action
            {columns.handle(7, "Action")}
          </th>
        </tr>
      </thead>
      <tbody>
        {entries.map((entry) => {
          const draft = drafts[entry.transactionId];
          const { spent, received } = spentAndReceived(entry.amount);
          const open = expanded === entry.transactionId;
          const name = rowName(entry);
          const options = optionsWithChosen(rowCategories(categories, entry.date, canOpenEarlier), draft?.account ?? "");
          const addNew = onAddCategory ? (name: string) => onAddCategory(entry, name) : undefined;
          // The category line's project: offered once the company has one to give, open on an income or expense category only.
          const project = draft?.project ?? "";
          const projectOptions = open && projects !== null ? projectChoices(projects, [project]) : [];
          const projectOpen = takesProject(draft?.account ?? "");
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
                    clearable
                    onAddNew={addNew}
                    inputAttributes={{ "aria-label": `Category, ${name}` }}
                  />
                  {/* Chosen in the details below: said here, so a row isn't posted to a project unseen. */}
                  {project !== "" && projectOpen ? <span className="mt-1 block truncate text-xs text-[var(--color-icon-secondary)]">{`Project: ${projectName(projects ?? [], project)}`}</span> : null}
                </td>
                <td className={`${CELL} text-right`}>
                  <div className="flex items-center justify-end gap-1">
                    <button type="button" disabled={busy} onClick={() => onPost(entry)} aria-label={`Post ${name}`} className="text-sm font-semibold text-[var(--color-link-text)] hover:underline disabled:opacity-50">
                      Post
                    </button>
                    <DropdownMenu
                      align="right"
                      items={[
                        { label: "Split", onSelect: () => onSplit(entry), disabled: busy },
                        { label: "Exclude", onSelect: () => onExclude(entry), disabled: busy }
                      ]}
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
                          clearable
                          onAddNew={addNew}
                        />
                      </div>
                      {projectOptions.length > 0 ? (
                        <div className="col-span-2" title={projectOpen ? undefined : PROJECT_HINT}>
                          <Select
                            label="Project"
                            value={project}
                            onChange={(chosen) => onDraft(entry.transactionId, { project: chosen })}
                            options={projectOptions}
                            placeholder=""
                            size="sm"
                            allowCustomValue={false}
                            clearable
                            disabled={!projectOpen}
                            onAddNew={onAddProject && projectOpen ? (typed) => onAddProject(entry, typed) : undefined}
                          />
                        </div>
                      ) : null}
                      <div className={projectOptions.length > 0 ? "col-span-4" : "col-span-2"}>
                        <InputField label="Memo" size="sm" value={draft?.memo ?? ""} onChange={(event) => onDraft(entry.transactionId, { memo: event.target.value })} />
                      </div>
                      <div className="col-span-4 flex justify-end gap-2">
                        <Button variant="secondary" size="sm" disabled={busy} onClick={() => onExclude(entry)}>
                          Exclude
                        </Button>
                        <Button variant="secondary" size="sm" disabled={busy} onClick={() => onSplit(entry)}>
                          Split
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
