import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type CreatePlaidLinkTokenMutationVariables = Exact<{
  itemId?: string | null | undefined;
}>;


export type CreatePlaidLinkTokenMutation = { createPlaidLinkToken: { linkToken: string } };

export type ConnectBankMutationVariables = Exact<{
  publicToken: string;
}>;


export type ConnectBankMutation = { connectBank: { itemId: string, institutionName: string | null } };

export type MapBankAccountMutationVariables = Exact<{
  itemId: string;
  accountId: string;
  ledgerAccount: string;
  importFrom?: string | null | undefined;
}>;


export type MapBankAccountMutation = { mapBankAccount: { itemId: string } };

export type UnmapBankAccountMutationVariables = Exact<{
  itemId: string;
  accountId: string;
}>;


export type UnmapBankAccountMutation = { unmapBankAccount: { itemId: string } };

export type RefreshBankAccountsMutationVariables = Exact<{
  itemId: string;
}>;


export type RefreshBankAccountsMutation = { refreshBankAccounts: { itemId: string } };

export type DisconnectBankMutationVariables = Exact<{
  itemId: string;
}>;


export type DisconnectBankMutation = { disconnectBank: boolean };

export type FetchBankTransactionsMutationVariables = Exact<{
  itemId: string;
}>;


export type FetchBankTransactionsMutation = { fetchBankTransactions: { added: number, stoppedBy: string | null } };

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

export const CreatePlaidLinkTokenDocument = new TypedDocumentString(`
    mutation CreatePlaidLinkToken($itemId: String) {
  createPlaidLinkToken(itemId: $itemId) {
    linkToken
  }
}
    `) as unknown as TypedDocumentString<CreatePlaidLinkTokenMutation, CreatePlaidLinkTokenMutationVariables>;
export const ConnectBankDocument = new TypedDocumentString(`
    mutation ConnectBank($publicToken: String!) {
  connectBank(publicToken: $publicToken) {
    itemId
    institutionName
  }
}
    `) as unknown as TypedDocumentString<ConnectBankMutation, ConnectBankMutationVariables>;
export const MapBankAccountDocument = new TypedDocumentString(`
    mutation MapBankAccount($itemId: String!, $accountId: String!, $ledgerAccount: String!, $importFrom: Date) {
  mapBankAccount(
    itemId: $itemId
    accountId: $accountId
    ledgerAccount: $ledgerAccount
    importFrom: $importFrom
  ) {
    itemId
  }
}
    `) as unknown as TypedDocumentString<MapBankAccountMutation, MapBankAccountMutationVariables>;
export const UnmapBankAccountDocument = new TypedDocumentString(`
    mutation UnmapBankAccount($itemId: String!, $accountId: String!) {
  unmapBankAccount(itemId: $itemId, accountId: $accountId) {
    itemId
  }
}
    `) as unknown as TypedDocumentString<UnmapBankAccountMutation, UnmapBankAccountMutationVariables>;
export const RefreshBankAccountsDocument = new TypedDocumentString(`
    mutation RefreshBankAccounts($itemId: String!) {
  refreshBankAccounts(itemId: $itemId) {
    itemId
  }
}
    `) as unknown as TypedDocumentString<RefreshBankAccountsMutation, RefreshBankAccountsMutationVariables>;
export const DisconnectBankDocument = new TypedDocumentString(`
    mutation DisconnectBank($itemId: String!) {
  disconnectBank(itemId: $itemId)
}
    `) as unknown as TypedDocumentString<DisconnectBankMutation, DisconnectBankMutationVariables>;
export const FetchBankTransactionsDocument = new TypedDocumentString(`
    mutation FetchBankTransactions($itemId: String!) {
  fetchBankTransactions(itemId: $itemId) {
    added
    stoppedBy
  }
}
    `) as unknown as TypedDocumentString<FetchBankTransactionsMutation, FetchBankTransactionsMutationVariables>;