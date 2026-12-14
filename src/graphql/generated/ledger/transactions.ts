import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type TransactionEntryFragment = { txid: string, date: string, flag: string, payee: string | null, narration: string | null, tags: Array<string>, links: Array<string>, enteredBy: string | null, metadata: Array<{ key: string, value: string }>, postings: Array<{ account: string, amount: { number: string, currency: string }, cost: { number: string, currency: string } | null, price: { number: string, currency: string } | null, metadata: Array<{ key: string, value: string }> }> };

export type TransactionQueryVariables = Exact<{
  txid: string;
}>;


export type TransactionQuery = { transaction: { txid: string, date: string, flag: string, payee: string | null, narration: string | null, tags: Array<string>, links: Array<string>, enteredBy: string | null, metadata: Array<{ key: string, value: string }>, postings: Array<{ account: string, amount: { number: string, currency: string }, cost: { number: string, currency: string } | null, price: { number: string, currency: string } | null, metadata: Array<{ key: string, value: string }> }> } | null };

export type TransactionsPageQueryVariables = Exact<{
  from?: string | null | undefined;
  to?: string | null | undefined;
  bankChanged: boolean;
  limit: number;
  offset: number;
}>;


export type TransactionsPageQuery = { journalPage: { total: number, entries: Array<{ txid: string, date: string, flag: string, payee: string | null, narration: string | null, tags: Array<string>, links: Array<string>, enteredBy: string | null, metadata: Array<{ key: string, value: string }>, postings: Array<{ account: string, amount: { number: string, currency: string }, cost: { number: string, currency: string } | null, price: { number: string, currency: string } | null, metadata: Array<{ key: string, value: string }> }> }> }, accounts: Array<{ name: string, metadata: Array<{ key: string, value: string }> }> };

export type TransactionAccountNamesQueryVariables = Exact<{ [key: string]: never; }>;


export type TransactionAccountNamesQuery = { accounts: Array<{ name: string, metadata: Array<{ key: string, value: string }> }> };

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
export const TransactionEntryFragmentDoc = new TypedDocumentString(`
    fragment TransactionEntry on Transaction {
  txid
  date
  flag
  payee
  narration
  tags
  links
  enteredBy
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
    metadata {
      key
      value
    }
  }
}
    `, {"fragmentName":"TransactionEntry"}) as unknown as TypedDocumentString<TransactionEntryFragment, unknown>;
export const TransactionDocument = new TypedDocumentString(`
    query Transaction($txid: TxId!) {
  transaction(txid: $txid) {
    ...TransactionEntry
  }
}
    fragment TransactionEntry on Transaction {
  txid
  date
  flag
  payee
  narration
  tags
  links
  enteredBy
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
    metadata {
      key
      value
    }
  }
}`) as unknown as TypedDocumentString<TransactionQuery, TransactionQueryVariables>;
export const TransactionsPageDocument = new TypedDocumentString(`
    query TransactionsPage($from: Date, $to: Date, $bankChanged: Boolean!, $limit: Int!, $offset: Int!) {
  journalPage(
    from: $from
    to: $to
    bankChanged: $bankChanged
    newestFirst: true
    limit: $limit
    offset: $offset
  ) {
    total
    entries {
      ...TransactionEntry
    }
  }
  accounts {
    name
    metadata {
      key
      value
    }
  }
}
    fragment TransactionEntry on Transaction {
  txid
  date
  flag
  payee
  narration
  tags
  links
  enteredBy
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
    metadata {
      key
      value
    }
  }
}`) as unknown as TypedDocumentString<TransactionsPageQuery, TransactionsPageQueryVariables>;
export const TransactionAccountNamesDocument = new TypedDocumentString(`
    query TransactionAccountNames {
  accounts {
    name
    metadata {
      key
      value
    }
  }
}
    `) as unknown as TypedDocumentString<TransactionAccountNamesQuery, TransactionAccountNamesQueryVariables>;