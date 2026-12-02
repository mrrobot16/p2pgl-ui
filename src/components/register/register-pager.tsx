"use client";

import type { RegisterPager as Pager } from "@/lib/register/register";

const STEP = "text-sm text-[var(--color-text-primary)] transition-colors hover:enabled:text-[var(--color-text-highlight)] disabled:cursor-default disabled:text-[var(--color-text-disabled)]";

/**
 * The old app's register pager, now that gl-node counts the lines
 * (docs/parity/register.md): `Go to: 3 of 12`, `<`, First, Previous,
 * `201-300 of 1,156`, Next, Last, `>`, greyed at the ends.
 */
export function RegisterPager({ pager, onPage }: { pager: Pager; onPage: (pageIndex: number) => void }) {
  const atFirst = pager.pageIndex === 0;
  const atLast = pager.pageIndex >= pager.pageCount - 1;
  const step = (label: string, target: number, disabled: boolean, ariaLabel?: string) => (
    <button type="button" disabled={disabled} onClick={() => onPage(target)} aria-label={ariaLabel} className={STEP}>
      {label}
    </button>
  );
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center gap-2 text-sm text-[var(--color-text-primary)]">
      <span>Go to:</span>
      {/* Not a control: the current page is where you are. */}
      <span aria-current="page">{pager.pageIndex + 1}</span>
      <span>{`of ${pager.pageCount}`}</span>
      {step("<", pager.pageIndex - 1, atFirst, "Previous page")}
      {step("First", 0, atFirst)}
      {step("Previous", pager.pageIndex - 1, atFirst)}
      <span>{pager.range}</span>
      {step("Next", pager.pageIndex + 1, atLast)}
      {step("Last", pager.pageCount - 1, atLast)}
      {step(">", pager.pageIndex + 1, atLast, "Next page")}
    </nav>
  );
}
