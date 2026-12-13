"use client";

import { useEffect, useRef } from "react";

import { requestConfirmation } from "@/components/ui/confirm-dialog";

/** A click that should be left to the browser: another tab or window, a download, or a key held for one. */
function leftToBrowser(event: MouseEvent, anchor: HTMLAnchorElement): boolean {
  return event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || anchor.target === "_blank" || anchor.hasAttribute("download");
}

/**
 * While `guarding`, leaving asks first (docs/parity/chart-of-accounts.md,
 * *Batch edit*): a link in the app asks *Discard your changes?*, and
 * reload or closing the tab gets the browser's own question. Back and
 * Forward can't be held up by Next's router, so they leave.
 */
export function useLeaveGuard(guarding: boolean, message: string): void {
  // A link let through after *Discard*, clicked again without asking.
  const passing = useRef(false);

  useEffect(() => {
    if (!guarding) return;
    function beforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    // Ahead of the links' own handlers (Next's are React's, on the page's root), so a kept edit never navigates.
    function click(event: MouseEvent) {
      if (passing.current || !(event.target instanceof Element)) return;
      const anchor = event.target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement) || leftToBrowser(event, anchor)) return;
      const address = new URL(anchor.href, window.location.href);
      if (address.origin !== window.location.origin || (address.pathname === window.location.pathname && address.search === window.location.search)) return;
      event.preventDefault();
      event.stopPropagation();
      void requestConfirmation({ title: "Discard your changes?", message, cancelLabel: "Keep editing", confirmLabel: "Discard" }).then((discard) => {
        if (!discard) return;
        passing.current = true;
        anchor.click();
        passing.current = false;
      });
    }
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", click, true);
    };
  }, [guarding, message]);
}
