/**
 * The account metadata the app keeps, all `ui-` keys (docs/parity/chart-of-accounts.md, step 14).
 * A module of its own: reading an account's type key needs no list of types (the bank inbox reads
 * it with the page, and names the type only once the inbox loads).
 *
 * gl-node reads `ui-type` and `ui-cash-flow` for its statement of
 * cash flows (docs/api-gaps.md item 22): don't rename them without telling
 * the gl-node session. `ui-name` is the name as typed, the one screens show
 * (src/lib/accounts/account-display.ts).
 */
export const ACCOUNT_METADATA_KEYS = { id: "ui-id", type: "ui-type", detailType: "ui-detail-type", description: "ui-description", cashFlow: "ui-cash-flow", name: "ui-name" } as const;
