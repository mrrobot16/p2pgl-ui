import { NodeLedgersDocument, type NodeLedgersQuery } from "@/graphql/generated/node/ledgers";
import { AcceptLedgerDocument, InviteLedgerDocument, JoinLedgerDocument, RemoveLedgerDocument, RestartLedgerDocument, type AcceptLedgerMutation, type JoinLedgerMutation } from "@/graphql/generated/node/node-companies";
import { NEW_MESH_PORTS } from "@/lib/companies/create-company";
import { nodeEndpointUrl, requestGraphql } from "@/lib/gl-node/client";

/**
 * The node's companies, through its node endpoint with the operator key
 * (docs/parity/companies-screen.md). The key is passed to each call and
 * kept nowhere: the screen holds it while it's open.
 */
export type OperatorSession = { nodeUrl: string; operatorKey: string };

export type NodeLedger = NodeLedgersQuery["ledgers"][number];

function endpoint(session: OperatorSession) {
  return { url: nodeEndpointUrl(session.nodeUrl), apiKey: session.operatorKey };
}

/** The node's companies, by name. */
export async function nodeLedgers(session: OperatorSession): Promise<NodeLedger[]> {
  const { ledgers } = await requestGraphql(endpoint(session), NodeLedgersDocument, {});
  return [...ledgers].sort((first, second) => first.name.localeCompare(second.name));
}

export async function restartLedger(session: OperatorSession, name: string): Promise<void> {
  await requestGraphql(endpoint(session), RestartLedgerDocument, { name });
}

export async function removeLedger(session: OperatorSession, name: string): Promise<void> {
  await requestGraphql(endpoint(session), RemoveLedgerDocument, { name });
}

/** An invitation line for a second server to join the company's mesh; `address` is how other servers reach this one. */
export async function inviteLedger(session: OperatorSession, name: string, address: string): Promise<string> {
  return (await requestGraphql(endpoint(session), InviteLedgerDocument, { name, address })).inviteLedger;
}

/** Joins the company an invitation invites to; the reply is for the inviting server's operator. */
export async function joinLedger(session: OperatorSession, invitation: string, address: string, newMeshPorts: string = NEW_MESH_PORTS): Promise<JoinLedgerMutation["joinLedger"]> {
  return (await requestGraphql(endpoint(session), JoinLedgerDocument, { invitation, address, newMeshPorts })).joinLedger;
}

export async function acceptLedger(session: OperatorSession, reply: string): Promise<AcceptLedgerMutation["acceptLedger"]> {
  return (await requestGraphql(endpoint(session), AcceptLedgerDocument, { reply })).acceptLedger;
}

/** The host other servers reach this one by, for an invitation: the node address's host name, without its port. */
export function invitationAddress(nodeUrl: string): string {
  try {
    return new URL(nodeUrl).hostname;
  } catch {
    return "";
  }
}

/** The address as the screen names the node: its host, with the port. */
export function nodeHost(nodeUrl: string): string {
  try {
    return new URL(nodeUrl).host;
  } catch {
    return nodeUrl;
  }
}
