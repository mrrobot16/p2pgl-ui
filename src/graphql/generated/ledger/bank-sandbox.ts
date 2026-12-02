import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type ConnectSandboxBankMutationVariables = Exact<{ [key: string]: never; }>;


export type ConnectSandboxBankMutation = { connectSandboxBank: { itemId: string, institutionName: string | null } };

export type FireSandboxWebhookMutationVariables = Exact<{
  itemId: string;
}>;


export type FireSandboxWebhookMutation = { fireSandboxWebhook: boolean };

export type ResetSandboxLoginMutationVariables = Exact<{
  itemId: string;
}>;


export type ResetSandboxLoginMutation = { resetSandboxLogin: boolean };

export type UpdateBankWebhooksMutationVariables = Exact<{ [key: string]: never; }>;


export type UpdateBankWebhooksMutation = { updateBankWebhooks: number };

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

export const ConnectSandboxBankDocument = new TypedDocumentString(`
    mutation ConnectSandboxBank {
  connectSandboxBank {
    itemId
    institutionName
  }
}
    `) as unknown as TypedDocumentString<ConnectSandboxBankMutation, ConnectSandboxBankMutationVariables>;
export const FireSandboxWebhookDocument = new TypedDocumentString(`
    mutation FireSandboxWebhook($itemId: String!) {
  fireSandboxWebhook(itemId: $itemId)
}
    `) as unknown as TypedDocumentString<FireSandboxWebhookMutation, FireSandboxWebhookMutationVariables>;
export const ResetSandboxLoginDocument = new TypedDocumentString(`
    mutation ResetSandboxLogin($itemId: String!) {
  resetSandboxLogin(itemId: $itemId)
}
    `) as unknown as TypedDocumentString<ResetSandboxLoginMutation, ResetSandboxLoginMutationVariables>;
export const UpdateBankWebhooksDocument = new TypedDocumentString(`
    mutation UpdateBankWebhooks {
  updateBankWebhooks
}
    `) as unknown as TypedDocumentString<UpdateBankWebhooksMutation, UpdateBankWebhooksMutationVariables>;