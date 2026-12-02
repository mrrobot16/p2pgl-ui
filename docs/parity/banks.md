# Parity: banks (connecting and mapping)

Status: checklist written 2026-11-29, its wording approved; built 2026-11-29. Built
before the bank inbox (`docs/parity/bank-transactions.md`), so the inbox
can be filled from the app itself (the maintainer, 2026-11-29).

**New work.** The old app had no bank feed: its *Link account* said it
wasn't available. So nothing here has an old screen to copy. It is built
from QuickBooks' structure (`bank-transactions-posted-tab.png`,
`bank-transactions-edit-account-panel.png`: the page header's *Link
account* split button, the account selector, the cards and a card's menu)
in the old app's parts and look (split button, side panel, select,
confirm dialog, toasts), through the impeccable skill. Its new wording was approved by the maintainer (2026-11-29).

gl-node (all shipped in 0.5.0): `connectedBanks`, `createPlaidLinkToken`,
`connectBank`, `mapBankAccount`, `unmapBankAccount`,
`refreshBankAccounts`, `disconnectBank`, `accounts`. Every change is admin
only, on the node that holds the company's banks (`plaid.enabled` in its
`ledger.json`); any other node answers `PLAID_NOT_ENABLED`.

Marks: `[ ]` to build, `[x]` built and checked, **waiting:** a gl-node API,
**left out:** not backed, **step 7:** comes with the inbox.

## The page

- [x] `/app/banking` (the old `/all-apps/bank-transactions`), page title
      *Bank Transactions*, in the All apps sub menu under Accounting, before
      Chart of Accounts (QuickBooks' and the old app's order). Step 8
      builds its header, the account selector and the cards; step 7 adds the
      tabs and the inbox below them
- [x] Page header: *Accounting / Bank transactions*, title *Bank
      transactions*
- [ ] *Update*: **step 7** (`fetchBankTransactions`)
- [x] *Link account* split button (QuickBooks): opens Plaid Link to connect
      a bank; its ▾ lists each connected bank with *Log in again*, *Refresh
      accounts*, *Choose accounts* (the mapping panel) and *Disconnect*

## Connecting a bank

- [x] Plaid Link's script (`cdn.plaid.com/link/v2/stable/link-initialize.js`)
      loaded only when *Link account* is pressed, never with the page
- [x] `createPlaidLinkToken`, then Link opens; Link's success hands back a
      public token for `connectBank`; toast *<Bank> connected*,
      then the mapping panel opens for it. Leaving Link changes nothing
- [x] Banks that log in on their own site (OAuth): the link token is kept
      in sessionStorage before Link opens; `/app/banking/plaid-oauth`, the
      address the node's `plaid.redirectUri` names, opens Link again with
      `receivedRedirectUri` and carries on as above
- [x] *Log in again* (a bank whose login expired, `lastErrorCode`
      `ITEM_LOGIN_REQUIRED`, or one with a consent notice, `lastNotice`):
      `createPlaidLinkToken(itemId)`, Link in update mode, then `connectBank`
      with its public token; toast *<Bank> is connected again*
- [x] A bank needing a new login: a notice on its accounts' cards, *<Bank>
      needs you to log in again* with *Log in again*

## Choosing accounts (the mapping panel)

- [x] A side panel (the old app's side modal; QuickBooks' *Edit Account*
      panel's place), title *<Bank> accounts*: each of the
      bank's accounts by name, `••1234`, and Plaid's type and subtype
      (*Checking*, *Credit card*)
- [x] Per account: *Import to* (a select of the open Assets and Liabilities
      accounts, from `accounts`, until account categories say which are
      banks and cards; QuickBooks matches a bank account to one ledger
      account) and *Import from* (a date; empty is the day the account was
      opened in the ledger, gl-node's default, said under it: *Empty: from
      when the account was opened*, new wording); *Save* calls
      `mapBankAccount` for each account changed; *Stop importing* clears the
      choice and *Save* calls `unmapBankAccount`; a refusal shows in the
      panel
- [x] An account not yet chosen says *Not imported*; nothing of
      it reaches the inbox until it is
- [x] *Refresh accounts* (`refreshBankAccounts`): accounts the bank added
      since show up, not imported; chosen ones keep their choice; the panel
      opens on them
- [x] Opening a ledger account from the panel (QuickBooks' *+ Add new*):
      built in step 14 (`docs/parity/chart-of-accounts.md`)

## Disconnecting

- [x] *Disconnect* asks first (the old confirm dialog): *Disconnect <Bank>?
      Its accounts stop importing. What's in the books stays.*;
      `disconnectBank`; toast *<Bank> disconnected*

## Account selector and cards (the page's top)

- [x] The accounts shown are the ledger accounts a connected bank's account
      imports to (**changed:** the old app listed every Bank and Credit Card
      category account; **waiting:** account categories, to list bank
      accounts not yet connected)
- [x] Selector (the old app's): round green icon (`Landmark`; `CreditCard`
      for Plaid's `credit` type), the account's name, chevron; its menu
      (460px): *Search by account name*, one row per account (icon, name,
      the bank's name and `••1234`); *No accounts match "x".*;
      *Hide account cards* / *Show account cards*. *Reorder accounts*:
      **left out** (a toast in the old app)
- [x] Cards, three per row, *Show all N accounts* / *Show fewer accounts*;
      the selected card has the 2px green border. A card: the account's
      name, the bank and `••1234`, *Posted: $y* (the ledger account's
      balance, `account(name)`), the bank's last sync. Its waiting count:
      **step 7**
- [x] *Bank: $x* (gl-node 0.7.0, `docs/api-gaps.md` item 3; the
      maintainer, 2026-12-02): `connectedBanks { accounts { currentBalance
      } }`. Once Plaid has sent one, it leads the card, large (QuickBooks'
      and the old app's place), with *Posted: $y* small below it; until
      then the card stays as it is, leading with *Posted*. A credit card's
      is shown as *Posted* shows it, what's owed positive, so the two lines
      compare at a glance. Hovering or focusing it says when gl-node read
      it: *As of 12/01/2026, 3:04 PM, from <Bank>* (`balanceReadAt`; new
      wording, approved 2026-12-02). `availableBalance` and `balanceUpdatedAt`: **left out**
      (QuickBooks' card shows neither). No refresh of its own: *Update* and
      the ▾'s *Refresh <bank>'s accounts* bring new balances
- [x] A card's pencil (QuickBooks' *Edit account details*): opens the
      mapping panel at that account
- [x] The selected account is kept in the address (`?account=…`)

## States and roles

- [x] No connected bank: *Connect your bank to bring in its transactions.*
      with *Link account* (**changed** from the old *No bank or
      credit card accounts yet. Add one from Chart of Accounts.*)
- [x] Banks connected, no account chosen: *Choose which accounts to import.*
      with *Choose accounts*
- [x] Plaid not enabled on this node (`PLAID_NOT_ENABLED`): *Bank
      connections aren't set up on this node.* (from the bank inbox
      checklist), with no *Link account*
- [x] A key that isn't an admin's: the changes are refused (`FORBIDDEN`):
      *Connecting and choosing bank accounts needs an admin key.* where it
      happens; the page itself shows (`connectedBanks` reads with any key).
      **waiting:** `me`, to hide what the key can't do before it asks
- [x] Plaid's own refusals (an institution down, a login error) in Plaid's
      words, from gl-node's message
- [x] The sandbox tools (`connectSandboxBank`, `fireSandboxWebhook`,
      `resetSandboxLogin`) and webhooks (`updateBankWebhooks`): built in
      step 12a (`docs/parity/me.md`), where `me` lists them
- [x] A key that isn't an admin's, since step 12a: what it may not change
      isn't shown (`docs/parity/me.md`)

## Proof

- [x] bun test: the cards from the connected banks (Liabilities positive,
      a zero in the account's currency), a bank's state (needs login,
      notice), the accounts a bank account may import to, the panel's
      changes. The OAuth return (`/app/banking/plaid-oauth`) is built but
      tested by neither: it needs a bank that logs in on its own site and a
      node `plaid.redirectUri`
- [x] Playwright against the test node with Plaid's sandbox
      (`E2E_PLAID_CLIENT_ID`, `E2E_PLAID_SECRET` in `.env`; skipped, saying
      so, without them): a company with Plaid on, a sandbox bank connected
      by the test (`connectSandboxBank`), the cards appear once accounts are
      chosen in the panel, refresh, disconnect; a write key is refused; a
      node without Plaid says so. Plaid Link itself (Plaid's iframe) opens
      from *Link account* and *Log in again* in the sandbox; its own screens
      are Plaid's. The tests run through `bun run test:e2e`
      (`scripts/e2e.ts`), which hands Playwright the environment Bun gives
      scripts. Budget: one request; 238.8 KB first-load JavaScript
