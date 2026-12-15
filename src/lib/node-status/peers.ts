import type { NodeStatusQuery } from "@/graphql/generated/ledger/node-status";

/** A server the company syncs with, as this one lists it (docs/parity/node-status.md, Peers). */
export type MeshPeer = NodeStatusQuery["meshPeers"][number];

const COUNT = new Intl.NumberFormat("en-US");
const HEARD = new Intl.DateTimeFormat("en-US", { month: "2-digit", day: "2-digit", year: "numeric", hour: "numeric", minute: "2-digit" });

// A node id is 64 characters: enough of each end to tell two apart by eye.
const START_SHOWN = 6;
const END_SHOWN = 4;

/** A node id shortened for a list: `8f3a91…c27e`. */
export function shortNodeId(identifier: string): string {
  return identifier.length <= START_SHOWN + END_SHOWN + 1 ? identifier : `${identifier.slice(0, START_SHOWN)}…${identifier.slice(-END_SHOWN)}`;
}

export function connectionWord(connected: boolean): string {
  return connected ? "Connected" : "Not connected";
}

/** When it was last heard from, in the person's time zone. gl-node keeps the time in memory only, so it has none until it hears from it again. */
export function lastHeardText(lastHeardFrom: string | null): string {
  // Newer ICU puts a narrow no-break space before AM and PM; a plain one is shown.
  return lastHeardFrom === null ? "Not since the last restart" : HEARD.format(new Date(lastHeardFrom)).replace(/ /g, " ");
}

/** *Peers connected*: `1 of 2`, or `0` with no peers. */
export function peersConnected(peers: readonly Pick<MeshPeer, "connected">[]): string {
  if (peers.length === 0) return "0";
  return `${COUNT.format(peers.filter((peer) => peer.connected).length)} of ${COUNT.format(peers.length)}`;
}
