"use client";

import { useEffect, type RefObject } from "react";

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

// The dialogs open, the last opened last: only that one keeps Tab inside.
const openTraps: HTMLElement[] = [];

function focusableInside(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((element) => element.offsetParent !== null);
}

/**
 * While `active`: focus moves into the container (its first focusable
 * element, or the container itself, which needs tabIndex -1), Tab and
 * Shift+Tab cycle inside it, and when it ends focus goes back to where it
 * was before.
 */
export function useFocusTrap(containerReference: RefObject<HTMLElement | null>, active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const container = containerReference.current;
    if (!container) return;

    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    (focusableInside(container)[0] ?? container).focus();
    openTraps.push(container);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Tab" || !container || openTraps.at(-1) !== container) return;
      const focusable = focusableInside(container);
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const current = document.activeElement;
      const outside = !(current instanceof Node) || !container.contains(current);
      if (event.shiftKey && (current === first || outside)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (current === last || outside)) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      openTraps.splice(openTraps.indexOf(container), 1);
      document.removeEventListener("keydown", handleKeyDown);
      previouslyFocused?.focus();
    };
  }, [active, containerReference]);
}
