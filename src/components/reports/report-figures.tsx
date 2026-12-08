"use client";

import { ChevronDown, ChevronRight } from "lucide-react";

import { negateAmounts, type Amounts } from "@/lib/money/amounts";
import { formatAmount } from "@/lib/money/format-amount";

// What every report's table shares, apart from the statements' own table so P&L Detail doesn't load that.

/** How figures are shown: as stored (1), or with the sign flipped (-1) for Income, Liabilities and Equity. */
export type DisplaySign = 1 | -1;

/**
 * A cell's figures, one line per currency. Empty: nothing, or for a total
 * `0.00` (the books have no figure there yet, so no currency to name).
 */
export function Figures({ amounts, sign, total = false }: { amounts: Amounts | null | undefined; sign: DisplaySign; total?: boolean }) {
  if (!amounts || amounts.length === 0) return total ? <>0.00</> : null;
  const shown = sign === -1 ? negateAmounts(amounts) : amounts;
  return (
    <>
      {shown.map((amount) => (
        <span key={amount.currency} className="block whitespace-nowrap">
          {formatAmount(amount)}
        </span>
      ))}
    </>
  );
}

/** A row's label that collapses and opens what's under it (a section, a parent account). */
export function ToggleLabel({ label, open, onToggle, strong }: { label: string; open: boolean; onToggle: () => void; strong: boolean }) {
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <button type="button" onClick={onToggle} aria-expanded={open} className={`flex w-full items-center gap-1.5 text-left ${strong ? "font-medium" : ""}`}>
      <Chevron className="h-3.5 w-3.5 shrink-0 text-[var(--color-icon-secondary)]" aria-hidden="true" />
      {label}
    </button>
  );
}
