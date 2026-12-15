"use client";

import { Figures, type DisplaySign } from "@/components/reports/report-figures";
import { negateAmounts, type Amounts } from "@/lib/money/amounts";
import { formatAmount } from "@/lib/money/format-amount";

// What the statements' table and By Payee's share, apart from report-figures.tsx so P&L Detail doesn't load it.

export const ROW_CLASSES = "border-b border-[var(--color-container-background-secondary)]";
export const CELL_CLASSES = "px-3 py-1 text-[var(--color-text-primary)]";
export const AMOUNT_CLASSES = `${CELL_CLASSES} text-right tabular-nums`;
// Accounts start 1.5rem in and go 1.5rem further per level (the old app's).
export const INDENT_BASE_REM = 1.5;
export const INDENT_STEP_REM = 1.5;

/** A cell's figures in one line, as a button's or link's name starts. */
export function spokenFigures(amounts: Amounts, sign: DisplaySign): string {
  return (sign === -1 ? negateAmounts(amounts) : amounts).map((amount) => formatAmount(amount)).join(", ");
}

/** A figure that opens the entries behind it; its name starts with what it shows. */
export function DrillButton({ amounts, sign, label, onDrill }: { amounts: Amounts; sign: DisplaySign; label: string; onDrill: () => void }) {
  return (
    <button type="button" onClick={onDrill} aria-label={`${spokenFigures(amounts, sign)}: entries for ${label}`} className="tabular-nums hover:text-[var(--color-link-text)] hover:underline">
      <Figures amounts={amounts} sign={sign} />
    </button>
  );
}
