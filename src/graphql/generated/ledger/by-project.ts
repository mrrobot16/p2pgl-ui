import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type ByProjectQueryVariables = Exact<{
  from: string;
  to: string;
}>;


export type ByProjectQuery = { groupedIncomeStatement: { groups: Array<{ value: string | null, exact: boolean, income: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, expenses: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, net: Array<{ number: string, currency: string }> }>, total: { exact: boolean, income: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, expenses: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, net: Array<{ number: string, currency: string }> } }, accounts: Array<{ name: string, metadata: Array<{ key: string, value: string }> }>, records: Array<{ description: string, metadata: Array<{ key: string, value: string }> }> };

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

export const ByProjectDocument = new TypedDocumentString(`
    query ByProject($from: Date!, $to: Date!) {
  groupedIncomeStatement(from: $from, to: $to, groupBy: {key: "ui-dim-project"}) {
    groups {
      value
      exact
      income {
        account
        balances {
          number
          currency
        }
      }
      expenses {
        account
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
    total {
      exact
      income {
        account
        balances {
          number
          currency
        }
      }
      expenses {
        account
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
  accounts {
    name
    metadata {
      key
      value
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
    `) as unknown as TypedDocumentString<ByProjectQuery, ByProjectQueryVariables>;