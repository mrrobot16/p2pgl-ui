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

export type ProjectsQueryVariables = Exact<{
  limit: number;
  offset: number;
}>;


export type ProjectsQuery = { records: Array<{ description: string, metadata: Array<{ key: string, value: string }> }> };

export type WriteProjectMutationVariables = Exact<{
  identifier: string;
  date: string;
  metadata: Array<MetadataInput> | MetadataInput;
  first: boolean;
  definition: Array<MetadataInput> | MetadataInput;
}>;


export type WriteProjectMutation = { definition?: { id: string }, project: { id: string } };

export type ProjectFiguresQueryVariables = Exact<{
  from: string;
  to: string;
}>;


export type ProjectFiguresQuery = { groupedIncomeStatement: { groups: Array<{ value: string | null, exact: boolean, income: Array<{ balances: Array<{ number: string, currency: string }> }>, expenses: Array<{ balances: Array<{ number: string, currency: string }> }>, net: Array<{ number: string, currency: string }> }> } };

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

export const ProjectsDocument = new TypedDocumentString(`
    query Projects($limit: Int!, $offset: Int!) {
  records(type: "ui-dimension-value", limit: $limit, offset: $offset) {
    description
    metadata {
      key
      value
    }
  }
}
    `) as unknown as TypedDocumentString<ProjectsQuery, ProjectsQueryVariables>;
export const WriteProjectDocument = new TypedDocumentString(`
    mutation WriteProject($identifier: String!, $date: Date!, $metadata: [MetadataInput!]!, $first: Boolean!, $definition: [MetadataInput!]!) {
  definition: writeRecord(
    type: "ui-dimension"
    description: "project"
    date: $date
    metadata: $definition
  ) @include(if: $first) {
    id
  }
  project: writeRecord(
    type: "ui-dimension-value"
    description: $identifier
    date: $date
    metadata: $metadata
  ) {
    id
  }
}
    `) as unknown as TypedDocumentString<WriteProjectMutation, WriteProjectMutationVariables>;
export const ProjectFiguresDocument = new TypedDocumentString(`
    query ProjectFigures($from: Date!, $to: Date!) {
  groupedIncomeStatement(from: $from, to: $to, groupBy: {key: "ui-dim-project"}) {
    groups {
      value
      exact
      income {
        balances {
          number
          currency
        }
      }
      expenses {
        balances {
          number
          currency
        }
      }
      net {
        number
        currency
      }
    }
  }
}
    `) as unknown as TypedDocumentString<ProjectFiguresQuery, ProjectFiguresQueryVariables>;