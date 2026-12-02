import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** A metadata entry to write: a `ui-` key and its text (011 unit 3). */
export type MetadataInput = {
  key: string;
  value: string;
};

export type OpenAccountMutationVariables = Exact<{
  name: string;
  date: string;
  currencies?: Array<string> | string | null | undefined;
  metadata?: Array<MetadataInput> | MetadataInput | null | undefined;
}>;


export type OpenAccountMutation = { openAccount: boolean };

export type UpdateAccountMutationVariables = Exact<{
  name: string;
  metadata: Array<MetadataInput> | MetadataInput;
}>;


export type UpdateAccountMutation = { updateAccount: boolean };

export type CloseAccountMutationVariables = Exact<{
  name: string;
  date: string;
}>;


export type CloseAccountMutation = { closeAccount: boolean };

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

export const OpenAccountDocument = new TypedDocumentString(`
    mutation OpenAccount($name: String!, $date: Date!, $currencies: [String!], $metadata: [MetadataInput!]) {
  openAccount(
    name: $name
    date: $date
    currencies: $currencies
    metadata: $metadata
  )
}
    `) as unknown as TypedDocumentString<OpenAccountMutation, OpenAccountMutationVariables>;
export const UpdateAccountDocument = new TypedDocumentString(`
    mutation UpdateAccount($name: String!, $metadata: [MetadataInput!]!) {
  updateAccount(name: $name, metadata: $metadata)
}
    `) as unknown as TypedDocumentString<UpdateAccountMutation, UpdateAccountMutationVariables>;
export const CloseAccountDocument = new TypedDocumentString(`
    mutation CloseAccount($name: String!, $date: Date!) {
  closeAccount(name: $name, date: $date)
}
    `) as unknown as TypedDocumentString<CloseAccountMutation, CloseAccountMutationVariables>;