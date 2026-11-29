"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

import { useBodyScrollLock } from "@/hooks/use-body-scroll-lock";
import { useFocusTrap } from "@/hooks/use-focus-trap";

type SidePanelProperties = {
  open: boolean;
  onClose: () => void;
  title: string;
  /** The buttons along the bottom (Cancel, Save). */
  footer: ReactNode;
  children: ReactNode;
};

/**
 * The old app's side modal (`add-account-modal.tsx`): a 640px panel from the
 * right over a dimmed page, the title centred with a close button, a
 * scrolling body and a footer of buttons. Focus stays inside while it's
 * open and goes back after; Escape and the dimmed page close it.
 */
export function SidePanel({ open, onClose, title, footer, children }: SidePanelProperties) {
  const panelReference = useRef<HTMLElement>(null);
  useBodyScrollLock(open);
  useFocusTrap(panelReference, open);

  const onCloseReference = useRef(onClose);
  useEffect(() => {
    onCloseReference.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onCloseReference.current();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex">
      <div aria-hidden="true" onClick={onClose} className="h-full flex-1 bg-black/40" />
      <aside
        ref={panelReference}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="flex h-screen w-[640px] max-w-full flex-col bg-[var(--color-container-background-primary)] text-[var(--color-text-primary)] shadow-2xl outline-none"
      >
        <header className="relative border-b border-[var(--color-divider-tertiary)] px-6 py-4 text-center">
          <h2 className="text-lg font-semibold text-[var(--color-text-global)]">{title}</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="absolute right-5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--color-icon-secondary)] hover:text-[var(--color-text-global)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        <footer className="flex items-center justify-end gap-2 border-t border-[var(--color-divider-tertiary)] px-6 py-3">{footer}</footer>
      </aside>
    </div>
  );
}
