import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type SetCompanyLabelMutationVariables = Exact<{
  label: string;
}>;


export type SetCompanyLabelMutation = { setLabel: string };

export type SetFiscalYearStartMutationVariables = Exact<{
  start: string;
}>;


export type SetFiscalYearStartMutation = { setFiscalYearStart: string };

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

export const SetCompanyLabelDocument = new TypedDocumentString(`
    mutation SetCompanyLabel($label: String!) {
  setLabel(label: $label)
}
    `) as unknown as TypedDocumentString<SetCompanyLabelMutation, SetCompanyLabelMutationVariables>;
export const SetFiscalYearStartDocument = new TypedDocumentString(`
    mutation SetFiscalYearStart($start: String!) {
  setFiscalYearStart(start: $start)
}
    `) as unknown as TypedDocumentString<SetFiscalYearStartMutation, SetFiscalYearStartMutationVariables>;