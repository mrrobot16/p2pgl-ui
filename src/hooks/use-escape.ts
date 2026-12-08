"use client";

import { useEffect, useRef } from "react";

// What Escape closes, the last opened last: a list over a dialog over a window closes first, alone.
const openLayers: symbol[] = [];

/** While `active`, Escape calls `onEscape`, unless something opened later is still open over it. */
export function useEscape(active: boolean, onEscape: () => void): void {
  const onEscapeReference = useRef(onEscape);
  useEffect(() => {
    onEscapeReference.current = onEscape;
  }, [onEscape]);

  useEffect(() => {
    if (!active) return;
    const layer = Symbol("layer");
    openLayers.push(layer);
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && openLayers.at(-1) === layer) onEscapeReference.current();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      openLayers.splice(openLayers.indexOf(layer), 1);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [active]);
}
