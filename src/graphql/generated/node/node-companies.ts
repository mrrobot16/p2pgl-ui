import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type RestartLedgerMutationVariables = Exact<{
  name: string;
}>;


export type RestartLedgerMutation = { restartLedger: { name: string, served: boolean, reason: string | null } };

export type RemoveLedgerMutationVariables = Exact<{
  name: string;
}>;


export type RemoveLedgerMutation = { removeLedger: { name: string, movedTo: string | null } };

export type InviteLedgerMutationVariables = Exact<{
  name: string;
  address: string;
}>;


export type InviteLedgerMutation = { inviteLedger: string };

export type JoinLedgerMutationVariables = Exact<{
  invitation: string;
  address: string;
  newMeshPorts: string;
}>;


export type JoinLedgerMutation = { joinLedger: { reply: string, trusts: Array<string>, ledger: { name: string, served: boolean, reason: string | null } } };

export type AcceptLedgerMutationVariables = Exact<{
  reply: string;
}>;


export type AcceptLedgerMutation = { acceptLedger: { address: string, ledger: { name: string } } };

export type SetPeerDetailsMutationVariables = Exact<{
  name: string;
  nodeId: string;
  peerName?: string | null | undefined;
  webAddress?: string | null | undefined;
}>;


export type SetPeerDetailsMutation = { setPeerDetails: { nodeId: string, name: string | null, webAddress: string | null } };

export class TypedDocumentString<TResult, TVariables>
  extends String
  implements DocumentTypeDecoration<TResult, TVariables>
{
  __apiType?: NonNullable<DocumentTypeDecoration<TResult, TVariables>['__apiType']>;
  private value: string;
  public __meta__?: Record<string, any> | undefined;

  constructor(value: string, __meta__?: Record<string, any> | undefined) {
    super(value);
    this.value = value;
    this.__meta__ = __meta__;
  }

  override toString(): string & DocumentTypeDecoration<TResult, TVariables> {
    return this.value;
  }
}

export const RestartLedgerDocument = new TypedDocumentString(`
    mutation RestartLedger($name: String!) {
  restartLedger(name: $name) {
    name
    served
    reason
  }
}
    `) as unknown as TypedDocumentString<RestartLedgerMutation, RestartLedgerMutationVariables>;
export const RemoveLedgerDocument = new TypedDocumentString(`
    mutation RemoveLedger($name: String!) {
  removeLedger(name: $name) {
    name
    movedTo
  }
}
    `) as unknown as TypedDocumentString<RemoveLedgerMutation, RemoveLedgerMutationVariables>;
export const InviteLedgerDocument = new TypedDocumentString(`
    mutation InviteLedger($name: String!, $address: String!) {
  inviteLedger(name: $name, address: $address)
}
    `) as unknown as TypedDocumentString<InviteLedgerMutation, InviteLedgerMutationVariables>;
export const JoinLedgerDocument = new TypedDocumentString(`
    mutation JoinLedger($invitation: String!, $address: String!, $newMeshPorts: String!) {
  joinLedger(
    invitation: $invitation
    address: $address
    newMeshPorts: $newMeshPorts
  ) {
    ledger {
      name
      served
      reason
    }
    reply
    trusts
  }
}
    `) as unknown as TypedDocumentString<JoinLedgerMutation, JoinLedgerMutationVariables>;
export const AcceptLedgerDocument = new TypedDocumentString(`
    mutation AcceptLedger($reply: String!) {
  acceptLedger(reply: $reply) {
    ledger {
      name
    }
    address
  }
}
    `) as unknown as TypedDocumentString<AcceptLedgerMutation, AcceptLedgerMutationVariables>;
export const SetPeerDetailsDocument = new TypedDocumentString(`
    mutation SetPeerDetails($name: String!, $nodeId: String!, $peerName: String, $webAddress: String) {
  setPeerDetails(
    name: $name
    nodeId: $nodeId
    peerName: $peerName
    webAddress: $webAddress
  ) {
    nodeId
    name
    webAddress
  }
}
    `) as unknown as TypedDocumentString<SetPeerDetailsMutation, SetPeerDetailsMutationVariables>;