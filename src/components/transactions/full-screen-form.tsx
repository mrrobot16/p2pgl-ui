"use client";

import { ArrowDown, History, X } from "lucide-react";
import { useRef, type ReactNode } from "react";

const ICON_BUTTON = "flex h-9 items-center gap-1.5 rounded-md px-2 text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]";

/** The old app's red toolbar links (RightTool's *Export CSV*, *Paste Excel*). */
export const TOOLBAR_LINK = "px-1 text-sm font-semibold text-[var(--color-negative)] hover:underline";

type FullScreenFormProperties = {
  title: string;
  onClose: () => void;
  /** Links and buttons between *Scroll to bottom* and *Close form*. */
  toolbar?: ReactNode;
  footer: ReactNode;
  children: ReactNode;
};

/**
 * The old app's full-screen form (`full-screen-form-shell.tsx`), over the
 * whole app: the title with the history icon, the toolbar, a scrolling
 * body and a pinned footer. Its *Pin*, *Feedback*, *Settings* and *Help*,
 * which did nothing, are left out.
 */
export function FullScreenForm({ title, onClose, toolbar, footer, children }: FullScreenFormProperties) {
  const body = useRef<HTMLDivElement>(null);
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[70] flex flex-col bg-[var(--color-container-background-accent)] text-[var(--color-text-primary)]">
      <header className="flex items-center justify-between bg-[var(--color-container-background-primary)] px-6 py-3">
        <h1 className="flex items-center gap-3 text-2xl text-[var(--color-text-global)]">
          <History className="h-6 w-6" aria-hidden="true" />
          {title}
        </h1>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Scroll to bottom"
            title="Scroll to bottom"
            onClick={() => body.current?.scrollTo({ top: body.current.scrollHeight, behavior: "smooth" })}
            className={`${ICON_BUTTON} text-[var(--color-negative)]`}
          >
            <ArrowDown className="h-5 w-5" aria-hidden="true" />
          </button>
          {toolbar}
          <button type="button" onClick={onClose} aria-label="Close form" className={`${ICON_BUTTON} ml-2`}>
            <X className="h-6 w-6" aria-hidden="true" />
          </button>
        </div>
      </header>
      <div ref={body} className="flex-1 overflow-y-auto">
        {children}
      </div>
      <footer className="flex items-center justify-between gap-4 border-t border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] px-6 py-3">{footer}</footer>
    </div>
  );
}
