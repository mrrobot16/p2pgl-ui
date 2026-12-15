import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type ByPayeeQueryVariables = Exact<{
  from: string;
  to: string;
}>;


export type ByPayeeQuery = { groupedIncomeStatement: { groups: Array<{ value: string | null, exact: boolean, income: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, expenses: Array<{ account: string, balances: Array<{ number: string, currency: string }> }> }>, total: { exact: boolean, income: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, expenses: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, net: Array<{ number: string, currency: string }> } }, accounts: Array<{ name: string, metadata: Array<{ key: string, value: string }> }> };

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

export const ByPayeeDocument = new TypedDocumentString(`
    query ByPayee($from: Date!, $to: Date!) {
  groupedIncomeStatement(from: $from, to: $to, groupBy: {payee: true}) {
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
}
    `) as unknown as TypedDocumentString<ByPayeeQuery, ByPayeeQueryVariables>;