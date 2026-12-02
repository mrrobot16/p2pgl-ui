import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type BalanceSheetFiguresFragment = { at: string, exact: boolean, assets: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, liabilities: Array<{ account: string, balances: Array<{ number: string, currency: string }> }>, equity: Array<{ account: string, balances: Array<{ number: string, currency: string }> }> };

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
export const BalanceSheetFiguresFragmentDoc = new TypedDocumentString(`
    fragment BalanceSheetFigures on BalanceSheet {
  at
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
    `, {"fragmentName":"BalanceSheetFigures"}) as unknown as TypedDocumentString<BalanceSheetFiguresFragment, unknown>;