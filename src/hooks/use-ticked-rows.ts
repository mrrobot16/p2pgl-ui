"use client";

import { useState } from "react";

const NOTHING: ReadonlySet<string> = new Set();

/** The selection after `identifiers` are ticked or unticked. */
export function withSelection(current: ReadonlySet<string>, identifiers: readonly string[], checked: boolean): Set<string> {
  const next = new Set(current);
  for (const identifier of identifiers) {
    if (checked) next.add(identifier);
    else next.delete(identifier);
  }
  return next;
}

/**
 * The rows ticked on a page of a list (docs/parity/editing.md, part 4).
 * `place` is the page shown, with its filters: another one starts with
 * none ticked, so nothing out of sight is ever deleted. `used` once any
 * was ticked: what they're ticked for loads then, and stays.
 */
export function useTickedRows(place: string) {
  const [state, setState] = useState({ place, ticked: NOTHING, used: false });
  if (state.place !== place) setState({ ...state, place, ticked: NOTHING });
  const ticked = state.place === place ? state.ticked : NOTHING;
  return {
    ticked,
    used: state.used,
    tick: (identifiers: readonly string[], checked: boolean) => setState((current) => ({ place: current.place, ticked: withSelection(current.ticked, identifiers, checked), used: true })),
    clear: () => setState((current) => ({ ...current, ticked: NOTHING }))
  };
}
