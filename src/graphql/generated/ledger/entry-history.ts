import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** What the bank did to a booked transaction (014 unit 4b). */
export type BankChangeKind =
  /** Sent again with another date or amount. */
  | 'CHANGED'
  /** Withdrawn: the bank no longer has it. */
  | 'REMOVED';

/**
 * What became of the bank transaction of a deleted entry from the bank feed
 * (unit 4a).
 */
export type BankOutcome =
  /**
   * Among the bank inbox's ignored (`excludeFromInbox`), on the server
   * that holds the company's banks.
   */
  | 'EXCLUDED'
  /**
   * Back in this server's bank inbox, to be booked again; once it has
   * room, if it is full.
   */
  | 'IN_INBOX'
  /**
   * The bank withdrew it after it was booked (`Transaction.bankChange`,
   * unit 4b): it doesn't go back to the inbox.
   */
  | 'REMOVED_BY_BANK'
  /**
   * This server holds no bank: the one that does puts it back in its
   * inbox.
   */
  | 'WAITING_FOR_BANK_SERVER';

export type ChangeKind =
  | 'DELETED'
  | 'EDITED'
  /**
   * The deleted entry from the bank feed was booked again from the bank
   * inbox (unit 4a): `to` is the version booked.
   */
  | 'POSTED_AGAIN';

/** An entry to delete. */
export type DeleteInput = {
  /**
   * For an entry from the bank feed (unit 4a): its bank transaction goes
   * among the bank inbox's ignored, not back to the waiting ones.
   */
  excludeFromInbox?: boolean;
  /** Its current version. */
  txid: string;
};

export type EntryVersionFragment = { txid: string, entryId: string, current: boolean, date: string, flag: string, payee: string | null, narration: string | null, tags: Array<string>, links: Array<string>, enteredBy: string | null, enteredByName: string | null, bankChange: { kind: BankChangeKind, date: string | null, amount: { number: string, currency: string } | null } | null, metadata: Array<{ key: string, value: string }>, postings: Array<{ account: string, totalPrice: boolean, bankLine: boolean, amount: { number: string, currency: string }, cost: { number: string, currency: string } | null, price: { number: string, currency: string } | null, metadata: Array<{ key: string, value: string }> }> };

export type EntryHistoryQueryVariables = Exact<{
  txid: string;
}>;


export type EntryHistoryQuery = { entryHistory: { entryId: string, currentTxid: string | null, versionCount: number, versions: Array<{ txid: string, entryId: string, current: boolean, date: string, flag: string, payee: string | null, narration: string | null, tags: Array<string>, links: Array<string>, enteredBy: string | null, enteredByName: string | null, bankChange: { kind: BankChangeKind, date: string | null, amount: { number: string, currency: string } | null } | null, metadata: Array<{ key: string, value: string }>, postings: Array<{ account: string, totalPrice: boolean, bankLine: boolean, amount: { number: string, currency: string }, cost: { number: string, currency: string } | null, price: { number: string, currency: string } | null, metadata: Array<{ key: string, value: string }> }> }>, changes: Array<{ kind: ChangeKind, from: string, to: string | null, by: string | null, byName: string | null, at: string, applied: boolean }> } | null, records: Array<{ description: string, metadata: Array<{ key: string, value: string }> }> };

export type TransactionVersionQueryVariables = Exact<{
  txid: string;
}>;


export type TransactionVersionQuery = { transaction: { txid: string, entryId: string, current: boolean, date: string, flag: string, payee: string | null, narration: string | null, tags: Array<string>, links: Array<string>, enteredBy: string | null, enteredByName: string | null, bankChange: { kind: BankChangeKind, date: string | null, amount: { number: string, currency: string } | null } | null, metadata: Array<{ key: string, value: string }>, postings: Array<{ account: string, totalPrice: boolean, bankLine: boolean, amount: { number: string, currency: string }, cost: { number: string, currency: string } | null, price: { number: string, currency: string } | null, metadata: Array<{ key: string, value: string }> }> } | null };

export type DeleteTransactionsMutationVariables = Exact<{
  items: Array<DeleteInput> | DeleteInput;
}>;


export type DeleteTransactionsMutation = { deleteTransactions: Array<{ txid: string, ok: boolean, code: string | null, message: string | null, currentTxid: string | null, bankOutcome: BankOutcome | null, assertionAccount: string | null, assertionDate: string | null }> };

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
export const EntryVersionFragmentDoc = new TypedDocumentString(`
    fragment EntryVersion on Transaction {
  txid
  entryId
  current
  date
  flag
  payee
  narration
  tags
  links
  enteredBy
  enteredByName
  bankChange {
    kind
    date
    amount {
      number
      currency
    }
  }
  metadata {
    key
    value
  }
  postings {
    account
    amount {
      number
      currency
    }
    cost {
      number
      currency
    }
    price {
      number
      currency
    }
    totalPrice
    bankLine
    metadata {
      key
      value
    }
  }
}
    `, {"fragmentName":"EntryVersion"}) as unknown as TypedDocumentString<EntryVersionFragment, unknown>;
export const EntryHistoryDocument = new TypedDocumentString(`
    query EntryHistory($txid: TxId!) {
  entryHistory(txid: $txid) {
    entryId
    currentTxid
    versionCount
    versions {
      ...EntryVersion
    }
    changes {
      kind
      from
      to
      by
      byName
      at
      applied
    }
  }
  records(type: "ui-dimension-value", limit: 10000) {
    description
    metadata {
      key
      value
    }
  }
}
    fragment EntryVersion on Transaction {
  txid
  entryId
  current
  date
  flag
  payee
  narration
  tags
  links
  enteredBy
  enteredByName
  bankChange {
    kind
    date
    amount {
      number
      currency
    }
  }
  metadata {
    key
    value
  }
  postings {
    account
    amount {
      number
      currency
    }
    cost {
      number
      currency
    }
    price {
      number
      currency
    }
    totalPrice
    bankLine
    metadata {
      key
      value
    }
  }
}`) as unknown as TypedDocumentString<EntryHistoryQuery, EntryHistoryQueryVariables>;
export const TransactionVersionDocument = new TypedDocumentString(`
    query TransactionVersion($txid: TxId!) {
  transaction(txid: $txid) {
    ...EntryVersion
  }
}
    fragment EntryVersion on Transaction {
  txid
  entryId
  current
  date
  flag
  payee
  narration
  tags
  links
  enteredBy
  enteredByName
  bankChange {
    kind
    date
    amount {
      number
      currency
    }
  }
  metadata {
    key
    value
  }
  postings {
    account
    amount {
      number
      currency
    }
    cost {
      number
      currency
    }
    price {
      number
      currency
    }
    totalPrice
    bankLine
    metadata {
      key
      value
    }
  }
}`) as unknown as TypedDocumentString<TransactionVersionQuery, TransactionVersionQueryVariables>;
export const DeleteTransactionsDocument = new TypedDocumentString(`
    mutation DeleteTransactions($items: [DeleteInput!]!) {
  deleteTransactions(items: $items) {
    txid
    ok
    code
    message
    currentTxid
    bankOutcome
    assertionAccount
    assertionDate
  }
}
    `) as unknown as TypedDocumentString<DeleteTransactionsMutation, DeleteTransactionsMutationVariables>;