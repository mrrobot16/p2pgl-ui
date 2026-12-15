"use client";

import { Copy } from "lucide-react";
import { useState } from "react";

import { COLUMN_LINES, useColumnResize } from "@/components/ui/column-resize";
import { connectionWord, lastHeardText, shortNodeId, type MeshPeer } from "@/lib/node-status/peers";

const HEADER_CELL = "relative h-10 overflow-hidden text-ellipsis whitespace-nowrap px-3 text-left text-sm font-semibold text-[var(--color-text-global)]";
const CELL = "px-3 py-2 align-top text-sm text-[var(--color-text-primary)]";
const SMALL_PRINT = "block text-xs text-[var(--color-icon-secondary)]";

/** A web address, ready to paste as the node's address when signing in to the company there. */
function WebAddress({ address }: { address: string }) {
  const [outcome, setOutcome] = useState<"copied" | "refused" | null>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(address);
      setOutcome("copied");
    } catch {
      // No clipboard on a plain http:// page, or the browser refused: the address is there to select.
      setOutcome("refused");
    }
  }
  return (
    <span className="flex items-start gap-2">
      <span className="min-w-0 break-all">{address}</span>
      <button type="button" onClick={() => void copy()} aria-label={`Copy ${address}`} className="flex shrink-0 items-center gap-1 text-[var(--color-link-text)] hover:underline">
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
        <span role="status">{outcome === "copied" ? "Copied" : outcome === "refused" ? "Couldn't copy" : "Copy"}</span>
      </button>
    </span>
  );
}

function PeerRow({ peer }: { peer: MeshPeer }) {
  return (
    <tr className="border-t border-[var(--color-table-divider)]">
      <td className={CELL} title={peer.id}>
        {peer.name === null ? null : <span className="block break-words text-[var(--color-text-global)]">{peer.name}</span>}
        <span className={`font-mono ${peer.name === null ? "" : SMALL_PRINT}`}>{shortNodeId(peer.id)}</span>
      </td>
      <td className={CELL}>{peer.connected ? connectionWord(true) : <span className="text-[var(--color-negative)]">{connectionWord(false)}</span>}</td>
      <td className={CELL}>{lastHeardText(peer.lastHeardFrom)}</td>
      <td className={CELL}>
        {peer.webAddress === null ? null : <WebAddress address={peer.webAddress} />}
        {peer.addresses.map((address) => (
          <span key={address} className={`${SMALL_PRINT} break-all font-mono`}>
            {address}
          </span>
        ))}
        {peer.webAddress === null && peer.addresses.length === 0 ? "—" : null}
      </td>
    </tr>
  );
}

/**
 * The servers the company syncs with (docs/parity/node-status.md, Peers),
 * connected or not, in gl-node's order. `canAskOperator`: an admin's key,
 * told where the ones without a name get one.
 */
export function PeersTable({ peers, canAskOperator }: { peers: readonly MeshPeer[]; canAskOperator: boolean }) {
  // Each heading's right edge resizes its column; Address takes what's left.
  const columns = useColumnResize("node-peers", 4, 3);
  if (peers.length === 0) return <p className="text-sm text-[var(--color-text-primary)]">This company has no peers.</p>;
  return (
    <>
      {canAskOperator && peers.some((peer) => peer.name === null) ? (
        <p className="mb-2 text-xs text-[var(--color-icon-secondary)]">This node&apos;s operator can name peers in Settings › Node › Companies.</p>
      ) : null}
      <div className="max-w-4xl overflow-x-auto">
        <table style={columns.tableStyle} className={`${COLUMN_LINES} w-full min-w-[640px] table-fixed border-collapse`}>
          <colgroup>
            <col className="w-44" style={columns.columnStyle(0)} />
            <col className="w-32" style={columns.columnStyle(1)} />
            <col className="w-48" style={columns.columnStyle(2)} />
            <col style={columns.columnStyle(3)} />
          </colgroup>
          <thead className="border-b border-[var(--color-table-divider-strong)]">
            <tr>
              <th className={HEADER_CELL}>
                Peer
                {columns.handle(0, "Peer")}
              </th>
              <th className={HEADER_CELL}>
                Status
                {columns.handle(1, "Status")}
              </th>
              <th className={HEADER_CELL}>
                Last heard from
                {columns.handle(2, "Last heard from")}
              </th>
              <th className={HEADER_CELL}>
                Address
                {columns.handle(3, "Address")}
              </th>
            </tr>
          </thead>
          <tbody>
            {peers.map((peer) => (
              <PeerRow key={peer.id} peer={peer} />
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
