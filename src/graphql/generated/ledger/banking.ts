import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type BankingFiguresFragment = { connectedBanks: Array<{ itemId: string, institutionName: string | null, connectedOn: string | null, lastSyncedAt: string | null, lastErrorCode: string | null, lastNotice: string | null, accounts: Array<{ accountId: string, name: string, mask: string | null, type: string, subtype: string | null, ledgerAccount: string | null, importFrom: string | null, balanceReadAt: string | null, currentBalance: { number: string, currency: string } | null }> }>, accounts: Array<{ name: string, openedOn: string, closedOn: string | null, currencies: Array<string>, metadata: Array<{ key: string, value: string }> }>, records: Array<{ description: string, metadata: Array<{ key: string, value: string }> }>, balanceSheet: { exact: boolean, assets: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, liabilities: Array<{ account: string, balances: Array<{ number: string, currency: string }> }> } };

export type InboxEntryFiguresFragment = { transactionId: string, itemId: string, accountId: string, accountName: string | null, accountMask: string | null, ledgerAccount: string | null, date: string, payee: string | null, description: string | null, category: string | null, amount: { number: string, currency: string } };

export type InboxPageFiguresFragment = { total: number, transactions: Array<{ transactionId: string, itemId: string, accountId: string, accountName: string | null, accountMask: string | null, ledgerAccount: string | null, date: string, payee: string | null, description: string | null, category: string | null, amount: { number: string, currency: string } }> };

export type BankingWithInboxQueryVariables = Exact<{
  at: string;
}>;


export type BankingWithInboxQuery = { bankInbox: { bankChanged: number, total: number, waitingByAccount: Array<{ itemId: string, accountId: string, waiting: number }>, transactions: Array<{ transactionId: string, itemId: string, accountId: string, accountName: string | null, accountMask: string | null, ledgerAccount: string | null, date: string, payee: string | null, description: string | null, category: string | null, amount: { number: string, currency: string } }> }, connectedBanks: Array<{ itemId: string, institutionName: string | null, connectedOn: string | null, lastSyncedAt: string | null, lastErrorCode: string | null, lastNotice: string | null, accounts: Array<{ accountId: string, name: string, mask: string | null, type: string, subtype: string | null, ledgerAccount: string | null, importFrom: string | null, balanceReadAt: string | null, currentBalance: { number: string, currency: string } | null }> }>, accounts: Array<{ name: string, openedOn: string, closedOn: string | null, currencies: Array<string>, metadata: Array<{ key: string, value: string }> }>, records: Array<{ description: string, metadata: Array<{ key: string, value: string }> }>, balanceSheet: { exact: boolean, assets: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, liabilities: Array<{ account: string, balances: Array<{ number: string, currency: string }> }> } };

export type IgnoredPageFiguresFragment = { total: number, transactions: Array<{ transactionId: string, itemId: string, transaction: { transactionId: string, itemId: string, accountId: string, accountName: string | null, accountMask: string | null, ledgerAccount: string | null, date: string, payee: string | null, description: string | null, category: string | null, amount: { number: string, currency: string } } | null }> };

export type BankingQueryVariables = Exact<{
  at: string;
}>;


export type BankingQuery = { connectedBanks: Array<{ itemId: string, institutionName: string | null, connectedOn: string | null, lastSyncedAt: string | null, lastErrorCode: string | null, lastNotice: string | null, accounts: Array<{ accountId: string, name: string, mask: string | null, type: string, subtype: string | null, ledgerAccount: string | null, importFrom: string | null, balanceReadAt: string | null, currentBalance: { number: string, currency: string } | null }> }>, accounts: Array<{ name: string, openedOn: string, closedOn: string | null, currencies: Array<string>, metadata: Array<{ key: string, value: string }> }>, records: Array<{ description: string, metadata: Array<{ key: string, value: string }> }>, balanceSheet: { exact: boolean, assets: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, liabilities: Array<{ account: string, balances: Array<{ number: string, currency: string }> }> } };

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
    metadata {
      key
      value
    }
  }
  records(type: "ui-dimension-value", limit: 10000) {
    description
    metadata {
      key
      value
    }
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
    bankChanged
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
    metadata {
      key
      value
    }
  }
  records(type: "ui-dimension-value", limit: 10000) {
    description
    metadata {
      key
      value
    }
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
    metadata {
      key
      value
    }
  }
  records(type: "ui-dimension-value", limit: 10000) {
    description
    metadata {
      key
      value
    }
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