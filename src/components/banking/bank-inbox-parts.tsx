"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import { SelectionBar } from "@/components/ui/selection-bar";
import { selectionSummary } from "@/lib/banking/inbox";
import type { Amount } from "@/lib/money/amounts";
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

/** The selection bar of the bank's tabs: what is selected, money out or in added up. */
export function BankSelectionBar({ entries, onClear, children }: { entries: readonly { amount: Amount }[]; onClear: () => void; children: ReactNode }) {
  if (entries.length === 0) return null;
  const summary = selectionSummary(entries);
  return (
    <SelectionBar label={`${summary.label}${summary.total ? ` ${summary.total.map((amount) => formatAmount(amount)).join(", ")}` : ""}`} onClear={onClear}>
      {children}
    </SelectionBar>
  );
}
