"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { ReactNode } from "react";

import { selectionSummary, type InboxEntry } from "@/lib/banking/inbox";
import { formatAmount } from "@/lib/money/format-amount";

/** The tabs' pager, the old app's: `1-50 of 120`, previous, `Page [n] of M`, next. */
export function Pager({ range, page, pageCount, onPage }: { range: string; page: number; pageCount: number; onPage: (page: number) => void }) {
  return (
    <nav aria-label="Pages" className="ml-auto flex items-center gap-3 text-sm text-[var(--color-text-primary)]">
      <span>{range}</span>
      <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)} className="rounded p-1 hover:bg-[var(--color-action-passive-subtle-hover)] disabled:opacity-40">
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      </button>
      <label className="flex items-center gap-1.5">
        Page
        <input
          type="number"
          min={1}
          max={pageCount}
          value={page}
          onChange={(event) => onPage(Number(event.target.value) || 1)}
          aria-label="Page"
          className="h-8 w-12 rounded border border-[var(--color-field-border)] bg-[var(--color-input-background)] px-1.5 text-center text-[var(--color-input-text)]"
        />
        {`of ${pageCount}`}
      </label>
      <button type="button" aria-label="Next page" disabled={page >= pageCount} onClick={() => onPage(page + 1)} className="rounded p-1 hover:bg-[var(--color-action-passive-subtle-hover)] disabled:opacity-40">
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </nav>
  );
}

/** A button on the selection bar: the bar takes the page's text colour as its ground, so its buttons take the bar's. */
export const BAR_BUTTON = "h-8 rounded-full border border-current px-4 text-sm font-semibold hover:opacity-80 disabled:opacity-50";

/**
 * The dark bar at the bottom while rows are selected (the old app's): what
 * is selected, money out or in added up, its buttons, and a close that
 * clears the selection.
 */
export function SelectionBar({ entries, onClear, children }: { entries: readonly InboxEntry[]; onClear: () => void; children: ReactNode }) {
  if (entries.length === 0) return null;
  const summary = selectionSummary(entries);
  return (
    <div role="region" aria-label="Selected transactions" className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-4 bg-[var(--color-text-global)] px-6 py-3 text-sm text-[var(--color-container-background-primary)]">
      <button type="button" onClick={onClear} aria-label="Clear selection" className="rounded p-1 hover:opacity-80">
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
      <span className="font-semibold">
        {summary.label}
        {summary.total ? ` ${summary.total.map((amount) => formatAmount(amount)).join(", ")}` : ""}
      </span>
      <div className="ml-auto flex gap-2">{children}</div>
    </div>
  );
}

/** The selection after `transactionIds` are ticked or unticked. */
export function withSelection(current: ReadonlySet<string>, transactionIds: readonly string[], checked: boolean): Set<string> {
  const next = new Set(current);
  for (const transactionId of transactionIds) {
    if (checked) next.add(transactionId);
    else next.delete(transactionId);
  }
  return next;
}
