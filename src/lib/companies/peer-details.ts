import { CompanyPeersDocument, type CompanyPeersQuery } from "@/graphql/generated/ledger/company-peers";
import { SetPeerDetailsDocument } from "@/graphql/generated/node/node-companies";
import type { OperatorSession } from "@/lib/companies/node-companies";
import { ledgerEndpointUrl, nodeEndpointUrl, requestGraphql } from "@/lib/gl-node/client";

/**
 * *Name its servers* (docs/parity/companies-screen.md): what this server
 * calls a company's other servers, and where their APIs are. As for the
 * rest of the screen, the operator key is passed to each call and kept
 * nowhere.
 */
export type CompanyPeer = CompanyPeersQuery["meshPeers"][number];

/** A server's two boxes, as typed. */
export type PeerDraft = { name: string; webAddress: string };

/** The company's other servers, in gl-node's order. */
export async function companyPeers(session: OperatorSession, company: string): Promise<CompanyPeer[]> {
  return (await requestGraphql({ url: ledgerEndpointUrl(session.nodeUrl, company), apiKey: session.operatorKey }, CompanyPeersDocument, {})).meshPeers;
}

/** The boxes as they open: what's set now. */
export function peerDraft(peer: Pick<CompanyPeer, "name" | "webAddress">): PeerDraft {
  return { name: peer.name ?? "", webAddress: peer.webAddress ?? "" };
}

/** What a draft is sent as: trimmed, the address without the slash a browser's bar ends it with, an empty box as none. */
export function sentDetails(draft: PeerDraft): { peerName: string | null; webAddress: string | null } {
  return { peerName: draft.name.trim() || null, webAddress: draft.webAddress.trim().replace(/\/+$/, "") || null };
}

/** Whether saving the draft would change anything. */
export function detailsChanged(peer: Pick<CompanyPeer, "name" | "webAddress">, draft: PeerDraft): boolean {
  const { peerName, webAddress } = sentDetails(draft);
  return peerName !== peer.name || webAddress !== peer.webAddress;
}

/** Saves one server's details; answers them as gl-node keeps them. */
export async function savePeerDetails(session: OperatorSession, company: string, nodeId: string, draft: PeerDraft): Promise<{ name: string | null; webAddress: string | null }> {
  const { setPeerDetails } = await requestGraphql({ url: nodeEndpointUrl(session.nodeUrl), apiKey: session.operatorKey }, SetPeerDetailsDocument, { name: company, nodeId, ...sentDetails(draft) });
  return { name: setPeerDetails.name, webAddress: setPeerDetails.webAddress };
}
