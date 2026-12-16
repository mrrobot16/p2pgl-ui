import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type JournalEntryFragment = { txid: string, date: string, payee: string | null, narration: string | null, metadata: Array<{ key: string, value: string }>, postings: Array<{ account: string, amount: { number: string, currency: string } }> };

export type JournalEntryWithLineKeysFragment = { txid: string, date: string, payee: string | null, narration: string | null, metadata: Array<{ key: string, value: string }>, postings: Array<{ account: string, amount: { number: string, currency: string }, metadata: Array<{ key: string, value: string }> }> };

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
export const JournalEntryFragmentDoc = new TypedDocumentString(`
    fragment JournalEntry on Transaction {
  txid
  date
  payee
  narration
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
  }
}
    `, {"fragmentName":"JournalEntry"}) as unknown as TypedDocumentString<JournalEntryFragment, unknown>;
export const JournalEntryWithLineKeysFragmentDoc = new TypedDocumentString(`
    fragment JournalEntryWithLineKeys on Transaction {
  txid
  date
  payee
  narration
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
    metadata {
      key
      value
    }
  }
}
    `, {"fragmentName":"JournalEntryWithLineKeys"}) as unknown as TypedDocumentString<JournalEntryWithLineKeysFragment, unknown>;