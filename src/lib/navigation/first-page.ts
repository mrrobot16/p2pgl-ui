/**
 * Whether the tab opened on the page at `path` (docs/parity/transactions.md,
 * the Journal Entry form's way out): its document was loaded there (a
 * bookmark, a typed address, a link from elsewhere, a reload), not reached by
 * a move inside the app. Then no page of the app is behind it to go back to.
 * `loadedAt` is the address the document was first loaded at (the browser's
 * navigation entry); moves inside the app never change it.
 */
export function openedOn(loadedAt: string, path: string): boolean {
  const shown = (address: string) => address.replace(/\.html$/, "").replace(/\/+$/, "") || "/";
  return shown(new URL(loadedAt).pathname) === shown(path);
}

/** The address the document was first loaded at, or null where the browser doesn't say. */
export function documentLoadedAt(): string | null {
  const [entry] = performance.getEntriesByType("navigation");
  return entry?.name ?? null;
}
