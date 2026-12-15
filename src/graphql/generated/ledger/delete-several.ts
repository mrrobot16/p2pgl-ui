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

export type BankEntriesBetweenQueryVariables = Exact<{
  from: string;
  to: string;
  limit: number;
  offset: number;
}>;


export type BankEntriesBetweenQuery = { journalPage: { total: number, entries: Array<{ txid: string, bankChange: { kind: BankChangeKind } | null }> } };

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

export const BankEntriesBetweenDocument = new TypedDocumentString(`
    query BankEntriesBetween($from: Date!, $to: Date!, $limit: Int!, $offset: Int!) {
  journalPage(
    from: $from
    to: $to
    linkPrefix: "plaid-"
    limit: $limit
    offset: $offset
  ) {
    total
    entries {
      txid
      bankChange {
        kind
      }
    }
  }
}
    `) as unknown as TypedDocumentString<BankEntriesBetweenQuery, BankEntriesBetweenQueryVariables>;