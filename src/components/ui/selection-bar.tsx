"use client";

import { X } from "lucide-react";
import type { ReactNode } from "react";

/** A button on the selection bar: the bar takes the page's text colour as its ground, so its buttons take the bar's. */
export const BAR_BUTTON = "h-8 rounded-full border border-current px-4 text-sm font-semibold hover:opacity-80 disabled:opacity-50";

/** The dark bar at the bottom while rows are selected (the old app's): what is selected, its buttons, and a close that clears the selection. */
export function SelectionBar({ label, onClear, children }: { label: string; onClear: () => void; children: ReactNode }) {
  return (
    <div role="region" aria-label="Selected transactions" className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-4 bg-[var(--color-text-global)] px-6 py-3 text-sm text-[var(--color-container-background-primary)]">
      <button type="button" onClick={onClear} aria-label="Clear selection" className="rounded p-1 hover:opacity-80">
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
      <span className="font-semibold">{label}</span>
      <div className="ml-auto flex gap-2">{children}</div>
    </div>
  );
}
