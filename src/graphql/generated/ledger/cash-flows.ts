import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** A report period, both days included (011 unit 12). */
export type PeriodInput = {
  from: string;
  to: string;
};

export type CashFlowsQueryVariables = Exact<{
  periods: Array<PeriodInput> | PeriodInput;
}>;


export type CashFlowsQuery = { accounts: Array<{ name: string, metadata: Array<{ key: string, value: string }> }>, cashFlowStatements: Array<{ exact: boolean, netIncome: Array<{ number: string, currency: string }>, operating: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, operatingTotal: Array<{ number: string, currency: string }>, investing: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, investingTotal: Array<{ number: string, currency: string }>, financing: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, financingTotal: Array<{ number: string, currency: string }>, netChange: Array<{ number: string, currency: string }>, cashAtStart: Array<{ number: string, currency: string }>, cashAtEnd: Array<{ number: string, currency: string }> }> };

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

export const CashFlowsDocument = new TypedDocumentString(`
    query CashFlows($periods: [PeriodInput!]!) {
  accounts {
    name
    metadata {
      key
      value
    }
  }
  cashFlowStatements(periods: $periods) {
    exact
    netIncome {
      number
      currency
    }
    operating {
      account
      balances {
        number
        currency
      }
    }
    operatingTotal {
      number
      currency
    }
    investing {
      account
      balances {
        number
        currency
      }
    }
    investingTotal {
      number
      currency
    }
    financing {
      account
      balances {
        number
        currency
      }
    }
    financingTotal {
      number
      currency
    }
    netChange {
      number
      currency
    }
    cashAtStart {
      number
      currency
    }
    cashAtEnd {
      number
      currency
    }
  }
}
    `) as unknown as TypedDocumentString<CashFlowsQuery, CashFlowsQueryVariables>;