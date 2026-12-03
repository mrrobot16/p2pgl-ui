import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/**
 * One transaction to book: the account it goes to (the other side of the
 * bank's), and the payee and narration when not Plaid's (an empty one
 * leaves it out).
 */
export type ClassifyInput = {
  account: string;
  narration?: string | null | undefined;
  payee?: string | null | undefined;
  transactionId: string;
};

/** One transaction to ignore, and why. */
export type IgnoreInput = {
  reason?: string | null | undefined;
  transactionId: string;
};

export type BankingFiguresFragment = { connectedBanks: Array<{ itemId: string, institutionName: string | null, connectedOn: string | null, lastSyncedAt: string | null, lastErrorCode: string | null, lastNotice: string | null, accounts: Array<{ accountId: string, name: string, mask: string | null, type: string, subtype: string | null, ledgerAccount: string | null, importFrom: string | null, balanceReadAt: string | null, currentBalance: { number: string, currency: string } | null }> }>, accounts: Array<{ name: string, openedOn: string, closedOn: string | null, currencies: Array<string> }>, balanceSheet: { exact: boolean, assets: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, liabilities: Array<{ account: string, balances: Array<{ number: string, currency: string }> }> } };

export type InboxEntryFiguresFragment = { transactionId: string, itemId: string, accountId: string, accountName: string | null, accountMask: string | null, ledgerAccount: string | null, date: string, payee: string | null, description: string | null, category: string | null, amount: { number: string, currency: string } };

export type InboxPageFiguresFragment = { total: number, transactions: Array<{ transactionId: string, itemId: string, accountId: string, accountName: string | null, accountMask: string | null, ledgerAccount: string | null, date: string, payee: string | null, description: string | null, category: string | null, amount: { number: string, currency: string } }> };

export type BankingWithInboxQueryVariables = Exact<{
  at: string;
}>;


export type BankingWithInboxQuery = { bankInbox: { total: number, waitingByAccount: Array<{ itemId: string, accountId: string, waiting: number }>, transactions: Array<{ transactionId: string, itemId: string, accountId: string, accountName: string | null, accountMask: string | null, ledgerAccount: string | null, date: string, payee: string | null, description: string | null, category: string | null, amount: { number: string, currency: string } }> }, connectedBanks: Array<{ itemId: string, institutionName: string | null, connectedOn: string | null, lastSyncedAt: string | null, lastErrorCode: string | null, lastNotice: string | null, accounts: Array<{ accountId: string, name: string, mask: string | null, type: string, subtype: string | null, ledgerAccount: string | null, importFrom: string | null, balanceReadAt: string | null, currentBalance: { number: string, currency: string } | null }> }>, accounts: Array<{ name: string, openedOn: string, closedOn: string | null, currencies: Array<string> }>, balanceSheet: { exact: boolean, assets: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, liabilities: Array<{ account: string, balances: Array<{ number: string, currency: string }> }> } };

export type BankFeedEntriesQueryVariables = Exact<{
  account: string;
  limit: number;
  offset: number;
}>;


export type BankFeedEntriesQuery = { journalPage: { total: number, entries: Array<{ txid: string, date: string, payee: string | null, narration: string | null, postings: Array<{ account: string, amount: { number: string, currency: string } }> }> } };

export type IgnoredPageFiguresFragment = { total: number, transactions: Array<{ transactionId: string, itemId: string, transaction: { transactionId: string, itemId: string, accountId: string, accountName: string | null, accountMask: string | null, ledgerAccount: string | null, date: string, payee: string | null, description: string | null, category: string | null, amount: { number: string, currency: string } } | null }> };

export type BankingQueryVariables = Exact<{
  at: string;
}>;


export type BankingQuery = { connectedBanks: Array<{ itemId: string, institutionName: string | null, connectedOn: string | null, lastSyncedAt: string | null, lastErrorCode: string | null, lastNotice: string | null, accounts: Array<{ accountId: string, name: string, mask: string | null, type: string, subtype: string | null, ledgerAccount: string | null, importFrom: string | null, balanceReadAt: string | null, currentBalance: { number: string, currency: string } | null }> }>, accounts: Array<{ name: string, openedOn: string, closedOn: string | null, currencies: Array<string> }>, balanceSheet: { exact: boolean, assets: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, liabilities: Array<{ account: string, balances: Array<{ number: string, currency: string }> }> } };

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

export type ClassifyBankTransactionsMutationVariables = Exact<{
  items: Array<ClassifyInput> | ClassifyInput;
}>;


export type ClassifyBankTransactionsMutation = { classifyBankTransactions: Array<{ transactionId: string, ok: boolean, code: string | null, message: string | null }> };

export type IgnoreBankTransactionsMutationVariables = Exact<{
  items: Array<IgnoreInput> | IgnoreInput;
}>;


export type IgnoreBankTransactionsMutation = { ignoreBankTransactions: Array<{ transactionId: string, ok: boolean, code: string | null, message: string | null }> };

export type RestoreBankTransactionsMutationVariables = Exact<{
  transactionIds: Array<string> | string;
}>;


export type RestoreBankTransactionsMutation = { restoreBankTransactions: Array<{ transactionId: string, ok: boolean, code: string | null, message: string | null }> };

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
export const BankingFiguresFragmentDoc = new TypedDocumentString(`
    fragment BankingFigures on QueryRoot {
  connectedBanks {
    itemId
    institutionName
    connectedOn
    lastSyncedAt
    lastErrorCode
    lastNotice
    accounts {
      accountId
      name
      mask
      type
      subtype
      ledgerAccount
      importFrom
      currentBalance {
        number
        currency
      }
      balanceReadAt
    }
  }
  accounts {
    name
    openedOn
    closedOn
    currencies
  }
  balanceSheet(at: $at) {
    exact
    assets {
      account
      balances {
        number
        currency
      }
    }
    liabilities {
      account
      balances {
        number
        currency
      }
    }
  }
}
    `, {"fragmentName":"BankingFigures"}) as unknown as TypedDocumentString<BankingFiguresFragment, unknown>;
export const InboxEntryFiguresFragmentDoc = new TypedDocumentString(`
    fragment InboxEntryFigures on InboxEntry {
  transactionId
  itemId
  accountId
  accountName
  accountMask
  ledgerAccount
  date
  amount {
    number
    currency
  }
  payee
  description
  category
}
    `, {"fragmentName":"InboxEntryFigures"}) as unknown as TypedDocumentString<InboxEntryFiguresFragment, unknown>;
export const InboxPageFiguresFragmentDoc = new TypedDocumentString(`
    fragment InboxPageFigures on BankInboxPage {
  total
  transactions {
    ...InboxEntryFigures
  }
}
    fragment InboxEntryFigures on InboxEntry {
  transactionId
  itemId
  accountId
  accountName
  accountMask
  ledgerAccount
  date
  amount {
    number
    currency
  }
  payee
  description
  category
}`, {"fragmentName":"InboxPageFigures"}) as unknown as TypedDocumentString<InboxPageFiguresFragment, unknown>;
export const IgnoredPageFiguresFragmentDoc = new TypedDocumentString(`
    fragment IgnoredPageFigures on IgnoredBankPage {
  total
  transactions {
    transactionId
    itemId
    transaction {
      ...InboxEntryFigures
    }
  }
}
    fragment InboxEntryFigures on InboxEntry {
  transactionId
  itemId
  accountId
  accountName
  accountMask
  ledgerAccount
  date
  amount {
    number
    currency
  }
  payee
  description
  category
}`, {"fragmentName":"IgnoredPageFigures"}) as unknown as TypedDocumentString<IgnoredPageFiguresFragment, unknown>;
export const BankingWithInboxDocument = new TypedDocumentString(`
    query BankingWithInbox($at: Date!) {
  ...BankingFigures
  bankInbox(first: 1000) {
    ...InboxPageFigures
    waitingByAccount {
      itemId
      accountId
      waiting
    }
  }
}
    fragment BankingFigures on QueryRoot {
  connectedBanks {
    itemId
    institutionName
    connectedOn
    lastSyncedAt
    lastErrorCode
    lastNotice
    accounts {
      accountId
      name
      mask
      type
      subtype
      ledgerAccount
      importFrom
      currentBalance {
        number
        currency
      }
      balanceReadAt
    }
  }
  accounts {
    name
    openedOn
    closedOn
    currencies
  }
  balanceSheet(at: $at) {
    exact
    assets {
      account
      balances {
        number
        currency
      }
    }
    liabilities {
      account
      balances {
        number
        currency
      }
    }
  }
}
fragment InboxEntryFigures on InboxEntry {
  transactionId
  itemId
  accountId
  accountName
  accountMask
  ledgerAccount
  date
  amount {
    number
    currency
  }
  payee
  description
  category
}
fragment InboxPageFigures on BankInboxPage {
  total
  transactions {
    ...InboxEntryFigures
  }
}`) as unknown as TypedDocumentString<BankingWithInboxQuery, BankingWithInboxQueryVariables>;
export const BankFeedEntriesDocument = new TypedDocumentString(`
    query BankFeedEntries($account: String!, $limit: Int!, $offset: Int!) {
  journalPage(
    account: $account
    linkPrefix: "plaid-"
    newestFirst: true
    limit: $limit
    offset: $offset
  ) {
    total
    entries {
      txid
      date
      payee
      narration
      postings {
        account
        amount {
          number
          currency
        }
      }
    }
  }
}
    `) as unknown as TypedDocumentString<BankFeedEntriesQuery, BankFeedEntriesQueryVariables>;
export const BankingDocument = new TypedDocumentString(`
    query Banking($at: Date!) {
  ...BankingFigures
}
    fragment BankingFigures on QueryRoot {
  connectedBanks {
    itemId
    institutionName
    connectedOn
    lastSyncedAt
    lastErrorCode
    lastNotice
    accounts {
      accountId
      name
      mask
      type
      subtype
      ledgerAccount
      importFrom
      currentBalance {
        number
        currency
      }
      balanceReadAt
    }
  }
  accounts {
    name
    openedOn
    closedOn
    currencies
  }
  balanceSheet(at: $at) {
    exact
    assets {
      account
      balances {
        number
        currency
      }
    }
    liabilities {
      account
      balances {
        number
        currency
      }
    }
  }
}`) as unknown as TypedDocumentString<BankingQuery, BankingQueryVariables>;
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
export const ClassifyBankTransactionsDocument = new TypedDocumentString(`
    mutation ClassifyBankTransactions($items: [ClassifyInput!]!) {
  classifyBankTransactions(items: $items) {
    transactionId
    ok
    code
    message
  }
}
    `) as unknown as TypedDocumentString<ClassifyBankTransactionsMutation, ClassifyBankTransactionsMutationVariables>;
export const IgnoreBankTransactionsDocument = new TypedDocumentString(`
    mutation IgnoreBankTransactions($items: [IgnoreInput!]!) {
  ignoreBankTransactions(items: $items) {
    transactionId
    ok
    code
    message
  }
}
    `) as unknown as TypedDocumentString<IgnoreBankTransactionsMutation, IgnoreBankTransactionsMutationVariables>;
export const RestoreBankTransactionsDocument = new TypedDocumentString(`
    mutation RestoreBankTransactions($transactionIds: [String!]!) {
  restoreBankTransactions(transactionIds: $transactionIds) {
    transactionId
    ok
    code
    message
  }
}
    `) as unknown as TypedDocumentString<RestoreBankTransactionsMutation, RestoreBankTransactionsMutationVariables>;
export const FetchBankTransactionsDocument = new TypedDocumentString(`
    mutation FetchBankTransactions($itemId: String!) {
  fetchBankTransactions(itemId: $itemId) {
    added
    stoppedBy
  }
}
    `) as unknown as TypedDocumentString<FetchBankTransactionsMutation, FetchBankTransactionsMutationVariables>;