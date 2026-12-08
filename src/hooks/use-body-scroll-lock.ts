"use client";

import { useEffect } from "react";

// How many dialogs are open: the page scrolls again once the last one closes, in whatever order they do.
let lockCount = 0;
let overflowBefore = "";

/** While `locked`, the page behind a dialog does not scroll. */
export function useBodyScrollLock(locked: boolean): void {
  useEffect(() => {
    if (!locked) return;
    if (lockCount === 0) {
      overflowBefore = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    lockCount += 1;
    return () => {
      lockCount -= 1;
      if (lockCount === 0) document.body.style.overflow = overflowBefore;
    };
  }, [locked]);
}
