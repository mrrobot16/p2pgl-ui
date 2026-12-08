"use client";

import { useSyncExternalStore } from "react";

// Said once new filters are in the address.
const ADDRESS_CHANGE_EVENT = "newgl:address-change";

/**
 * Puts a page's filters in the address. Through the History API, which
 * Next's useSearchParams follows: in the static export a search-only
 * router.replace never commits, and a filter is the browser's alone.
 */
export function replaceAddressQuery(path: string, query: string): void {
  window.history.replaceState(null, "", query === "" ? path : `${path}?${query}`);
  window.dispatchEvent(new Event(ADDRESS_CHANGE_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(ADDRESS_CHANGE_EVENT, onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener(ADDRESS_CHANGE_EVENT, onChange);
    window.removeEventListener("popstate", onChange);
  };
}

/**
 * The address's query, kept in step at once as filters are written (a typed
 * search included: the field shows each key as it's pressed), and empty in
 * the static export's HTML, so the first render matches it.
 */
export function useAddressQuery(): URLSearchParams {
  const search = useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => ""
  );
  return new URLSearchParams(search);
}
