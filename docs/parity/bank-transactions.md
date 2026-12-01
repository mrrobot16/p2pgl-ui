# Parity: bank transactions

Status: checklist written 2026-11-24; the inbox built 2026-11-29. Connecting banks and
choosing their accounts moved to `docs/parity/banks.md`, built first (the
maintainer, 2026-11-29); this is the inbox below the account cards.

Old app: `src/app/(app)/all-apps/bank-transactions/page.tsx`,
`src/components/accounting/bank-transactions-page.tsx` and its parts
(`bank-txn-detail-form.tsx`, `split-transaction-modal.tsx`,
`bank-txn-suggestions.tsx`, `bank-txn-row-suggestion.tsx`).

**The model changed.** The old screen kept its Pending queue in the
browser's localStorage, filled by hand or with sample data; there was no
bank feed (*Link account* said it wasn't available). Here the Pending tab is
gl-node's bank inbox, filled from Plaid (entry 008), and connecting a bank
is real. So this screen gains a flow the old one never had: connecting a
bank and mapping its accounts. That flow has no old screen to copy; it is
built from the old app's own parts (split button, side modal, select,
toasts) and goes through the impeccable skill as new work inside the old
visual language.

gl-node: `connectedBanks`, `bankInbox(itemId, first, offset)`,
`classifyBankTransactions`, `ignoreBankTransactions`,
`createPlaidLinkToken`, `connectBank`, `mapBankAccount`,
`unmapBankAccount`, `refreshBankAccounts`, `disconnectBank`,
`fetchBankTransactions`, `account(name)`, `accounts`,
`journal(account, …)`. The inbox needs a write key; connecting and mapping
need an admin key.

Marks: `[ ]` to build, `[x]` built and checked, **waiting:** a gl-node API,
**left out:** an old placeholder or a local-only feature with no place now,
**changed:** must differ, **new:** not in the old app.

## Route and header

- [x] `/app/banking` (the old `/all-apps/bank-transactions`; see CLAUDE.md), page title *Bank Transactions*, inside
      the All apps sub menu
- [x] Page header: *Accounting / Bank transactions*, title *Bank
      transactions*
- [ ] Quick-add menu (new expense, deposit, …): **waiting:** entry forms
- [x] *Link account* and its ▾: `docs/parity/banks.md`

## Account selector and cards

- [x] Built with the banks (`docs/parity/banks.md`); this step adds each
      card's waiting count (a grey badge) and each selector row's *N
      Transactions* (99+ cap), from the inbox, counted in the browser until
      `bankInbox` filters by account (`docs/api-gaps.md` item 2)

## Tabs and toolbar

- [x] Segmented tabs *Pending (N)*, *Posted*; *Excluded*: left out (below)
- [x] *Add transaction* and its inline form: **left out** (local-only rows
      in the old app; a hand entry belongs to the entry forms or drafts)
- [x] *Load sample transactions*: **left out** (dev-only local data)
- [x] *Go to bank register*: built in step 15 (`docs/parity/register.md`)
- [x] **new:** *Update* (plan question 5, answered): calls
      `fetchBankTransactions` for every connected bank, then reloads the
      inbox; a toast says what came in (*N new transactions*, or *You're up
      to date*). Admin keys; a refusal (`FORBIDDEN`) says *Update needs an
      admin key.* (new wording). Plaid's sandbox gives a new bank's history
      in waves, so a second Update can still bring some
- [x] Search (320px) over the description and payee
- [x] *Filter by date*: All dates, Last 30 days, This month, This year
      (Pending and Posted)
- [x] *Filter transactions*: All transactions (N), Categorized (N),
      Uncategorized (N), on Pending (a category chosen this session); every
      Posted row is categorized, so it isn't offered there
- [x] Pager: *a-b of N*, previous, *Page [n] of M*, next; 50 per page;
      resets to page 1 when the tab, search, filters or account change;
      hidden with no rows
- [x] Print, Export, Settings icon buttons: **left out** (they do nothing
      in the old app)

## Pending tab (the inbox)

- [x] Columns: checkbox, *Date*, *Bank description*, *Spent*, *Received*,
      *From/To*, *Match/Categorize*, *Action* (attachments, comments and
      *Purpose* below)
- [x] Rows from `bankInbox`, oldest first as gl-node returns them.
      **changed:** the old app showed newest first (the maintainer,
      2026-11-29: oldest first). The whole inbox loads (its first 1,000 with
      the screen's one request, the rest seven pages of 1,000 to a request),
      since `bankInbox` filters by bank, not account (`docs/api-gaps.md`
      item 2), and the cards count each account's; a read key, refused the
      inbox, gets the screen's figures in a second request without it
- [x] *Date* `MM/DD/YYYY`; *Bank description*: the payee (Plaid's merchant)
      on the first line, the bank's description below in the small red
      uppercase line
- [x] *Spent* / *Received* from the amount's sign (money out is negative)
- [ ] Attachments column (paperclip, upload): **waiting:** the store's
      files
- [x] Comments column: **left out** (disabled in the old app)
- [x] *From/To*: **waiting:** vendors and customers (store). Until then
      the payee Plaid gave is shown, and gl-node books it as the entry's
      payee
- [ ] *Purpose* (Business / Personal): **waiting:** somewhere to keep it
      (entry metadata)
- [x] *Match/Categorize*: a select of open Income and Expenses accounts
      (**changed:** the old list was the Expense, Other Expense, Income and
      Other Income categories; **waiting:** categories to match it exactly)
      with each account's root as its right label; the choice (and the memo)
      is kept for the browser session until posted
- [ ] Category suggestions and the new-vendor marker: **waiting:** bank
      rules and suggestions
- [x] *Post*: `classifyBankTransactions` with the account and the memo as
      narration (gl-node keeps Plaid's payee and description otherwise);
      *Select a category first* when none; toast *Transaction posted*; a
      refused one shows gl-node's message (`ALREADY_BOOKED`,
      `ACCOUNT_NOT_MAPPED`, `ACCOUNT_NOT_OPEN`, …). A transaction gl-node
      booked or excluded leaves the list at once, before the inbox reloads
- [x] ▾ *Exclude*: `ignoreBankTransactions`, toast *Transaction excluded*.
      *Split*: **waiting:** split booking (`docs/api-gaps.md` item 4);
      *Create rule*: **waiting:** bank rules
- [x] The bank description opens the detail form under the row: *Bank
      account*, *Date*, *Full bank description*, *Category*, *Memo* (sent as
      the narration), *Post*, *Exclude*, close. *Transaction type*: **left
      out** (gl-node has no types; the sign says money in or out).
      *Purpose*, *From/To*, *Product/Service*, *Files*, *Show suggestions*:
      **waiting** as above
- [x] Empty: *No pending transactions.*; loading: skeleton rows (the old
      *Loading…* in the shared skeleton)

## Posted tab

- [x] Rows: entries of the selected account booked from the feed
      (`journal(account)` with a `plaid-…` link), newest first, loaded when
      the tab opens
- [x] Columns: *Date*, *Bank description*, *Spent*, *Received*, *From/To*,
      *Match/Category* (the other account, *Split* when several),
      *Transaction Posted*. The checkbox and *Action* come with *Undo*;
      comments: **left out**; *Purpose*: **waiting**
- [x] *Transaction Posted* link to the register: **waiting:** `register`
      and entry type metadata; shows the date until then
- [ ] Row expands: *Description* (*<account> shows this as <b>x</b>*) and
      *Memo*: **later**: the entry's payee and narration are the row's own
      text; *Undo* (**waiting**) is what the expanded row would carry
- [ ] *Undo*: **waiting:** corrections (014)
- [x] Empty: *No posted transactions.*

## Excluded tab

- [ ] Columns: checkbox, *Date*, *Bank description*, *Amount*, *Action*:
      with the tab
- [ ] Rows and *Undo*: **waiting:** listing and restoring ignored items
      (`docs/api-gaps.md` item 1). Until then the tab is left out; *Exclude*
      still works from Pending (the maintainer, 2026-11-29)
- [x] *Delete* (local rows in the old app): **left out**

## Selection bar

- [x] Dark sticky bar at the bottom when rows are selected: *N money out
      transactions -$x* / *N money in transactions $x* / *N transactions*;
      close (*Clear selection*); its buttons in the bar's own colours
- [x] Pending: *Post* (one `classifyBankTransactions` call for up to 200;
      toast *N transactions posted*, *K still need a category.*, or
      *Nothing was posted*; a refusal in gl-node's words) and *Exclude* (one
      `ignoreBankTransactions` call; *N transactions excluded*)
- [x] Posted: *Undo* (**waiting:** corrections), *Edit* and *New message*
      (**left out**, disabled in the old app): no selection on Posted until
      *Undo*
- [ ] Excluded: *Undo* (**waiting**, as above)

## States and roles

- [x] No connected bank: as `docs/parity/banks.md` (approved wording)
- [x] A read key: the inbox is refused (`FORBIDDEN`): the cards show, and
      the inbox says *Your key can't do this.*; **waiting:** `me` to say it
      before asking
- [x] Plaid not enabled on this node: the page says so instead of *Link
      account*

## Proof

- [x] bun test: spent and received from signed amounts, the selection
      summary, filters and counts, page maths, the Posted rows, the screen's
      one request and its inbox pages, a read key's second request
- [x] Playwright against the test node with Plaid's sandbox
      (`docs/parity/banks.md`, Proof; companies of its own, with a write and
      a read key): the account's waiting transactions oldest first with the
      card's count; *Select a category first*; *Post* books to the category
      chosen (gl-node's entry carries the `plaid-` link) and Posted shows it;
      the detail form's memo becomes the narration; search and the category
      filter; the selection bar posts two and says one still needs a
      category, then excludes two; *Update* brings a newly mapped account's
      transactions, then is up to date; a write key can't *Update*; a read
      key sees the cards and *Your key can't do this.* for the inbox. Budget:
      the page's first-load JavaScript is 242.4 KB, the inbox's and the
      panel's code in files of their own
