/**
 * Asks every screen to read its data again (docs/parity/app-shell.md): after
 * a write that timed out, which may still have landed, the screens show
 * what's in the books instead of sending the write again; and after a
 * delete in the transaction's window (docs/parity/editing.md), the list or
 * report behind it shows the books without the entry. The data hooks
 * (`useLedgerQueries`, `useLedgerLoad`) and the node's companies screen
 * follow the count.
 */

let rereads = 0;
const listeners = new Set<() => void>();

/** Every screen reads again. */
export function rereadEverything(): void {
  rereads += 1;
  listeners.forEach((listener) => listener());
}

/** How many times the screens were asked to read again, for `useSyncExternalStore`. */
export function rereadCount(): number {
  return rereads;
}

export function subscribeToRereads(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
