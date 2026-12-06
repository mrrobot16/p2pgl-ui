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

export type BankFeedEntriesQueryVariables = Exact<{
  account: string;
  limit: number;
  offset: number;
}>;


export type BankFeedEntriesQuery = { journalPage: { total: number, entries: Array<{ txid: string, date: string, payee: string | null, narration: string | null, postings: Array<{ account: string, amount: { number: string, currency: string } }> }> } };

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