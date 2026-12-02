import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** What a key is on this company. */
export type CallerRole =
  | 'ADMIN'
  /** The node's own key: everything, on every company of this node. */
  | 'OPERATOR'
  | 'READ'
  | 'WRITE';

export type MeQueryVariables = Exact<{ [key: string]: never; }>;


export type MeQuery = { me: { ledger: string, label: string | null, fiscalYearStart: string | null, role: CallerRole, userId: string | null, name: string | null, expires: string | null, allowedFields: Array<string> } };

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

export const MeDocument = new TypedDocumentString(`
    query Me {
  me {
    ledger
    label
    fiscalYearStart
    role
    userId
    name
    expires
    allowedFields
  }
}
    `) as unknown as TypedDocumentString<MeQuery, MeQueryVariables>;