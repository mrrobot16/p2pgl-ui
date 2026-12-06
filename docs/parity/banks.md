# Parity: banks (connecting and mapping)

Status: checklist written 2026-11-29, its wording approved; built 2026-11-29.
Adding a bank's accounts to the chart in one go: checklist written
2026-12-02 (*Adding a bank's accounts to the chart of accounts*), built
the same day. Built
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
- [x] *Update*: built in step 7 (`fetchBankTransactions`, `docs/parity/bank-transactions.md`)
- [x] *Link account* split button (QuickBooks): opens Plaid Link to connect
      a bank; its ▾ lists each connected bank with *Log in again*, *Refresh
      accounts*, *Choose accounts* (the mapping panel) and *Disconnect*
- [x] **new** (the maintainer, 2026-12-06, wording approved): the bank
      actions (*Link account*, *Log in again*, *Refresh accounts*, the
      accounts panel's *Save*, *Disconnect* and *Update*) and their gl-node
      operations load in the background after the page's first paint, as
      the inbox's code does, not with the page. Nothing changes on screen;
      a click before they're in waits for them, the page busy meanwhile.
      Bank transactions' first load about 1.7 KB lighter (from 249.8 KB of
      its 250 KB). Built 2026-12-06: `bank-actions.ts` and
      `bank-actions.graphql`, fetched once the page has painted (seen
      fetched with no click); 1.3 KB lighter, to 248.5 KB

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
- [x] **changed** (the maintainer, 2026-12-04, wording approved): after
      *Save* maps an account (a new choice, or a new *Import to* or
      *Import from*), the page fetches that bank's transactions itself
      (`fetchBankTransactions`, what *Update* does, for that bank only),
      then reloads; the page is busy until then. A toast says what came
      in: *N new transactions from <bank>*; none yet: *No transactions
      from <bank> yet. Update brings them once the bank sends them.*
      Plaid's sandbox gives a new bank's history in waves, so *Update*
      brings the rest. A refusal, or Plaid stopping the fetch
      (`stoppedBy`), shows in a toast; the choices stay saved. *Stop
      importing* alone fetches nothing. Built 2026-12-04: Playwright on Plaid's
      sandbox, Saving chosen in the panel and its transactions in the
      inbox after *Save*, one fetch and no *Update*
- [x] An account not yet chosen says *Not imported*; nothing of
      it reaches the inbox until it is
- [x] *Refresh accounts* (`refreshBankAccounts`): accounts the bank added
      since show up, not imported; chosen ones keep their choice; the panel
      opens on them
- [x] Opening a ledger account from the panel (QuickBooks' *+ Add new*):
      built in step 14 (`docs/parity/chart-of-accounts.md`)

## Adding a bank's accounts to the chart of accounts

**New work** (the maintainer, 2026-12-02, from a screenshot of the panel
on a fresh company): *Import to* only lists accounts already in the
chart, and *+ Add new* makes them one at a time. Neither QuickBooks nor
the old app adds a bank's accounts in one go; QuickBooks' *Get
transactions from* (when connecting) is the model for the date. gl-node
0.7.0 has what it needs: `openAccount` and `mapBankAccount`. Decisions
and wording approved by the maintainer (2026-12-02).

- [x] *Add to chart of accounts* at the top of the accounts panel, for a
      key `me` lets run `openAccount` (an admin's), when the bank has an
      account not matched: it shows a list in the panel's place
- [x] The list: heading *Add to chart of accounts*; *Each account ticked
      opens in your chart of accounts and is chosen for Import to. Save
      starts importing.*; every account not matched (not *Import to*
      already, in the chart or in the panel's choices), ticked
- [x] Per account: its label (*Plaid Checking ••0000*), its type and detail
      type (*Bank · Checking*), and *Name* (Plaid's name, editable) with the
      full name it makes under the root (*Assets › Plaid-Checking*), as
      *New account* makes names (`nameSegment`). A name already taken (closed
      accounts too, any case) gets the account's mask
      (*Assets › Plaid-Checking-0000*); one typed that's still taken, or
      empty, says the *New account* form's words: *Enter the account's
      name.*, *Use letters or digits in the name.*, *There's already an
      account named …*
- [x] Types from Plaid's (the chart's own types and detail types):
      depository checking, savings, money market → *Bank* with *Checking*,
      *Savings*, *Money Market*; another depository → *Bank*, *Checking*;
      credit → *Credit Card*; loan → *Long Term Liabilities*, *Notes
      Payable*; investment or brokerage → *Other Current Assets*,
      *Investments - Other*; other → *Other Current Assets*, *Other Current
      Assets*. Each account's metadata as *New account* writes it (`ui-id`,
      `ui-type`, `ui-detail-type`)
- [x] *Get transactions from*: *This year (January 1, 2026)* (the default),
      *Last year (January 1, 2025)*, *Today*, *Custom date* with a date:
      the accounts open on that day, and *Import from* stays empty (gl-node
      imports from the day the account opened)
- [x] Currency: the one Plaid gives with the account's balance, else the
      company's most used (`mostUsedCurrency`)
- [x] *Cancel* goes back to the panel; *Add 4 accounts* (*Add 1 account*)
      opens each ticked account (`openAccount`), then fills its row's *Import
      to*; the panel is back, and its *Save* starts importing. Toast *4
      accounts added to your chart of accounts*; some refused: *3 accounts
      added to your chart of accounts*, *Plaid Saving wasn't: <gl-node's
      message>*; those refused stay in the list, to try again
- [x] Proof: bun test, the types and detail types from Plaid's, the names
      and the mask on a taken one, the dates of *Get transactions from*;
      Playwright with Plaid's sandbox: connect, *Add to chart of accounts*,
      the accounts in the chart with their types, *Save*, then their
      transactions in the inbox; a write key sees no button. Built
      2026-12-02: bun test (`bank-to-chart.test.ts`) as listed;
      Playwright on Plaid's sandbox, one account matched beforehand left
      out, two of the rest added (one renamed, from last year), each
      opened on that day with its type and detail type, matched, and on a
      card after *Save*. A write key can't open the panel at all (no
      *Choose accounts*), so it can't reach the button. Budget: Bank
      transactions 249.3 KB, the list's code in the panel's own file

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
- [x] **changed** (the maintainer, 2026-12-03): the cards, and the
      selector's rows, by how many transactions wait in each, most first;
      a tie, or a key that can't see the inbox, by bank, then account. The
      order is the one the page opened with, so posting doesn't move the
      cards; it's sorted again when the page opens. With no account in the
      address, the first card (the most waiting) is the one selected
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
