import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type DeletedEntriesPageQueryVariables = Exact<{
  limit: number;
  offset: number;
}>;


export type DeletedEntriesPageQuery = { deletedEntries: { total: number, entries: Array<{ transaction: { txid: string, date: string, flag: string, payee: string | null, narration: string | null, metadata: Array<{ key: string, value: string }>, postings: Array<{ account: string, amount: { number: string, currency: string } }> }, change: { by: string | null, byName: string | null, at: string } }> }, accounts: Array<{ name: string, metadata: Array<{ key: string, value: string }> }> };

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

export const DeletedEntriesPageDocument = new TypedDocumentString(`
    query DeletedEntriesPage($limit: Int!, $offset: Int!) {
  deletedEntries(limit: $limit, offset: $offset) {
    total
    entries {
      transaction {
        txid
        date
        flag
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
      change {
        by
        byName
        at
      }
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
    `) as unknown as TypedDocumentString<DeletedEntriesPageQuery, DeletedEntriesPageQueryVariables>;