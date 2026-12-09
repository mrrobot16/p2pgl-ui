import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type ChartOfAccountsQueryVariables = Exact<{
  at: string;
  withBanks: boolean;
}>;


export type ChartOfAccountsQuery = { accounts: Array<{ name: string, openedOn: string, closedOn: string | null, currencies: Array<string>, metadata: Array<{ key: string, value: string }> }>, balanceSheet: { exact: boolean, assets: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, liabilities: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, equity: Array<{ account: string, balances: Array<{ number: string, currency: string }> }> }, connectedBanks?: Array<{ institutionName: string | null, accounts: Array<{ accountId: string, ledgerAccount: string | null, balanceReadAt: string | null, currentBalance: { number: string, currency: string } | null }> }> };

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

export const ChartOfAccountsDocument = new TypedDocumentString(`
    query ChartOfAccounts($at: Date!, $withBanks: Boolean!) {
  accounts {
    name
    openedOn
    closedOn
    currencies
    metadata {
      key
      value
    }
  }
  balanceSheet(at: $at) {
    exact
    assets {
      account
      balances {
        number
        currency
      }
    }
    liabilities {
      account
      balances {
        number
        currency
      }
    }
    equity {
      account
      balances {
        number
        currency
      }
    }
  }
  connectedBanks @include(if: $withBanks) {
    institutionName
    accounts {
      accountId
      ledgerAccount
      currentBalance {
        number
        currency
      }
      balanceReadAt
    }
  }
}
    `) as unknown as TypedDocumentString<ChartOfAccountsQuery, ChartOfAccountsQueryVariables>;