# Parity: bank transactions

Status: checklist written 2026-11-24; the inbox built 2026-11-29. Connecting banks and
choosing their accounts moved to `docs/parity/banks.md`, built first (the
maintainer, 2026-11-29); this is the inbox below the account cards. On
gl-node 0.7.0 (2026-12-02): the Excluded tab (`docs/api-gaps.md` item 1),
the Posted tab from the feed's own entries (item 5), the inbox and its
counts by account (item 2) and the bank's balance on each card (item 3,
`docs/parity/banks.md`); decisions and new wording approved by the
maintainer (2026-12-02), the wording under *Wording*.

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
need an admin key. gl-node 0.7.0: `bankInbox(accountId)` and its
`waitingByAccount { itemId accountId waiting }`,
`journalPage(account, linkPrefix: "plaid-", newestFirst: true)` with
`total`, `ignoredBankTransactions(itemId, accountId, first, offset)` (the
latest excluded first, up to 1,000 a page, with `total`) and
`restoreBankTransactions(transactionIds)` (up to 200 a call, each restored
or refused on its own: `NOT_IGNORED`, `NO_DETAILS`, `BANK_NOT_CONNECTED`,
`BANK_INBOX_FULL`), both a write key's.

Marks: `[ ]` to build, `[x]` built and checked, **waiting:** a gl-node API,
**left out:** an old placeholder or a local-only feature with no place now,
**changed:** must differ, **new:** not in the old app.

## Route and header

- [x] `/app/banking` (the old `/all-apps/bank-transactions`; see CLAUDE.md), page title *Bank Transactions*, inside
      the All apps sub menu
- [x] Page header: *Accounting / Bank transactions*, title *Bank
      transactions*
- [x] Quick-add menu (*+ Expense* ▾): *Quick-add* below
- [x] *Link account* and its ▾: `docs/parity/banks.md`

## Quick-add

Checklist decided with the maintainer, and built, 2026-12-08. The old
app's `QuickAddMenu` (`register-header-actions.tsx`), here and on the
registers. Its full-page forms aren't ours: the register's entry row does
the work (`docs/parity/register.md`, *Entering transactions*).

- [x] A split button for a key that can enter transactions
      (`appendTransaction`); a read key has none
- [x] The account decides what it offers. Bank: *+ Expense*, then
      *+ Deposit*, *+ Check*, *+ Transfer* and *+ Journal* in the menu.
      Credit card: *+ Expense*, then *+ CC credit*, *+ Transfer* and
      *+ Journal*. Any other: *+ Transfer*, then *+ Journal*
- [x] **changed:** Other current asset registers: *+ Expense*, then
      *+ Transfer* and *+ Journal*
- [x] Bank Transactions: left of *Update*, for the selected card's account.
      It opens that account's register with the row started, in the same
      tab, where the row warns that the account imports from the bank.
      Coming back shows the page as it was left, with *< Back To Banking*
      too. Hidden until a bank account is imported
- [x] Registers: at the top right of the page, beside *Add check* ▾ above
      the table, which stays. It starts the row in place. A row with
      something typed asks first: *Discard this transaction?* / *What you
      typed won't be kept.*
- [x] *+ Journal* opens the journal entry form in the same tab; closing it
      comes back
- **Left out:** *+ Sales Receipt*, *+ Receive Payment* and *+ Pay Bills*
      (the store, 015)
- [x] Proof: bun test, what each kind of account offers. Playwright: an
      expense started from Bank Transactions on Plaid's sandbox and saved;
      each kind of register; a typed row asked about; *+ Journal* and back;
      a read key. Screenshots in light and dark; no request more on either
      page; within 250 KB

## Account selector and cards

- [x] Built with the banks (`docs/parity/banks.md`); this step adds each
      card's waiting count (a grey badge) and each selector row's *N
      Transactions* (99+ cap)
- [x] Those counts and *Pending (N)* from gl-node's `waitingByAccount`
      (item 2), exact however long the inbox is, never counted in the
      browser; an account it doesn't list has 0 waiting
- [x] The card's *Bank: $x*: `docs/parity/banks.md` (item 3)

## Tabs and toolbar

- [x] Segmented tabs *Pending (N)*, *Posted*
- [x] *Excluded* after them (QuickBooks), no count, for a key `me` lets
      read `ignoredBankTransactions`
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
- [x] Search on Excluded too; its date and category filters aren't shown
      there (the old app's and QuickBooks' Excluded tab)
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
- [x] **new** (the maintainer, 2026-12-07): The account, the tab, the
      search, the date and category filters and the page come back as they
      were left, from the address and the tab's memory: see
      `docs/parity/app-shell.md`, *coming back to a page as it was left*

## Pending tab (the inbox)

- [x] Columns: checkbox, *Date*, *Bank description*, *Spent*, *Received*,
      *From/To*, *Match/Categorize*, *Action* (attachments, comments and
      *Purpose* below)
- [x] Rows from `bankInbox`, oldest first as gl-node returns them.
      **changed:** the old app showed newest first (the maintainer,
      2026-11-29: oldest first). A read key, refused the inbox, gets the
      screen's figures in a second request without it
- [x] Loading (item 2; the maintainer, 2026-12-02: one request): the
      screen's one request brings the inbox's first 1,000, every account's,
      with `waitingByAccount`; when that's the whole inbox, the selected
      account's rows are picked from it and choosing another card asks
      nothing. Past 1,000 waiting, the other pages of every account are no
      longer asked for: the selected account's own come from
      `bankInbox(accountId)` (1,000 a page, seven pages to a request), asked
      when its card is chosen, skeleton rows meanwhile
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
- [x] **changed** (the maintainer, 2026-12-06, wording approved):
      *Match/Categorize* lists every open account but the one the bank
      account imports to (QuickBooks' *All accounts*): an owner's
      contribution to Equity, a loan to Liabilities, a transfer to another
      bank. Grouped by root, Income and Expenses first, then Assets,
      Liabilities and Equity, by name within each, the root on the right.
      An account that opens after the row says *Opens 12/02/2026*, as
      before. Built 2026-12-06
- [x] **changed** (the maintainer, 2026-12-06, wording approved): on the
      right of each account in a row's *Category* list, its type, as the
      chart's *Account type* column (*Bank*, *Credit Card*, *Income*,
      *Expenses*, *Cost of Goods Sold*, *Equity*…), or its root for an
      account with no type recorded (one made outside the app), in place of
      the root and of *Opens 12/02/2026*. An account that opens after the
      row can be chosen like any other; choosing it asks *Open … earlier?*,
      which says when it opens. For a key `me` doesn't let open accounts
      earlier, it stays greyed, its tooltip saying *Opens 12/02/2026*.
      Built 2026-12-06: the page's request asks each account's details;
      the type is named once the inbox loads, so the list of types stays
      out of the page's first load. bun test (the types, the root without
      one, the greyed account's tooltip); Playwright on Plaid's sandbox, a
      card opened as *credit-card* shown as *Credit Card*
- [x] **new** (the maintainer, 2026-12-05, wording approved): *+ Add new*
      in a row's *Category* and in its detail form's (QuickBooks' *+ Add
      new account*), as the rule in `docs/parity/app-shell.md` says. *New
      account* opens with *Expenses* chosen for money out (*Spent*) and
      *Income* for money in (*Received*); once saved, it's that row's
      category. A new income or expense account opens on January 1, 1970,
      so it takes any row. Built 2026-12-05: the page's one *New account*
      panel, loaded on demand; Playwright on Plaid's sandbox, *+ Add new
      "Coffee Runs"* on a row of money out opening as Expenses, the row
      posted to it, and a row of money in opening as Income
- [x] **changed** (the maintainer, 2026-12-06, wording approved): a
      balance sheet account (Assets, Liabilities, Equity) made from a row
      starts its *As of* on the oldest of the bank account's rows on *For
      review*, or this row's if older, so it takes the whole feed. Built
      2026-12-06
- [x] An account that opens after the row's date (the maintainer,
      2026-12-02, wording approved): in that row's list and its detail form's *Category*,
      greyed with *Opens 12/02/2026* as its right label, and it can't be
      chosen (gl-node would refuse it: `ACCOUNT_NOT_OPEN`). The screen's
      request asks each account's `openedOn`. A refusal that still comes
      (a choice kept from before) says *Coding Services opens on
      12/02/2026, after this transaction (09/07/2026).* in place of
      gl-node's *Validation: Account … not open at …*
- [x] **changed** (the maintainer, 2026-12-04, wording approved; gl-node
      0.8.0): an account that opens after the row's date can be chosen
      (when `me`'s `allowedFields` has `openAccountEarlier`; otherwise it
      stays greyed), still with *Opens 12/02/2026*. Choosing it asks, in a
      confirm dialog titled *Open Coding Services earlier?*: *Coding
      Services opens on 12/02/2026, after this transaction (09/07/2026).*
      When the bank account's ledger account opens after the row too, the
      dialog is titled *Open these accounts earlier?* and adds *Checking
      opens on 03/01/2026, after it too.* Buttons *Cancel* and *Open from
      01/03/2026*: the oldest of the bank account's rows on *For review*,
      or this row's if older, so one call per account covers the feed.
      *Open from …* calls `openAccountEarlier` for each account named,
      then the category is chosen; `OPEN_NOT_EARLIER` counts as done;
      `CLOSED_BEFORE_OPENED` shows gl-node's message and nothing is
      chosen. *Post* on a row dated before the bank account's ledger
      account opens asks the same way first (*Open Checking earlier?*),
      then posts. A refusal for a kept choice offers the same dialog
      (approved 2026-12-02 for the category; the bank-side account added
      2026-12-04, as gl-node 0.8.0 needs both open on the row's date).
      Built 2026-12-04: bun test (the late accounts, the day they open
      from, the dialog's words); Playwright on Plaid's sandbox, a bank
      account importing to an account opened today: *Post* asks to open
      it, *Cancel* posts nothing, *Open from* opens it from the oldest
      row and posts; a category opened today says *Opens* and asks when
      chosen; a key `me` doesn't let open accounts earlier still sees it
      greyed, and a kept choice is refused in our words
- [x] **changed** (the maintainer, 2026-12-06, wording approved): *Post*
      asks the same way for any account the booking needs that opens after
      the row: the account chosen, whatever its type, and the bank
      account's. A refusal for one is said in our words,
      *Shareholder-contribution2 opens on 12/06/2026, after this
      transaction (09/07/2026).*, never gl-node's *Validation: Account …
      not open at …*. Built 2026-12-06: bun test (the list, every account's
      refusal and the bank account's); Playwright on Plaid's sandbox, the
      list without the bank's own account, *+ Add new* as Equity from the
      oldest row and posted, and an Equity account opened today asking to
      open earlier, then posted
- [ ] Category suggestions and the new-vendor marker: **waiting:** bank
      rules and suggestions
- [x] *Post*: `classifyBankTransactions` with the account and the memo as
      narration (gl-node keeps Plaid's payee and description otherwise);
      *Select a category first* when none; toast *Transaction posted*; a
      refused one shows gl-node's message (`ALREADY_BOOKED`,
      `ACCOUNT_NOT_MAPPED`, `ACCOUNT_NOT_OPEN`, …). A transaction gl-node
      booked or excluded leaves the list at once, before the inbox reloads
- [x] ▾ *Exclude*: `ignoreBankTransactions`, toast *Transaction excluded*.
      *Split*: its own section below (gl-node 0.9.0); *Create rule*:
      **waiting:** bank rules
- [x] The bank description opens the detail form under the row: *Bank
      account*, *Date*, *Full bank description*, *Category*, *Memo* (sent as
      the narration), *Post*, *Exclude*, close. *Transaction type*: **left
      out** (gl-node has no types; the sign says money in or out).
      *Purpose*, *From/To*, *Product/Service*, *Files*, *Show suggestions*:
      **waiting** as above. *Project*, beside *Category*, once the company
      has projects (2026-12-16; `docs/parity/projects.md`, part 4)
- [x] Empty: *No pending transactions.*; loading: skeleton rows (the old
      *Loading…* in the shared skeleton)

## Split (gl-node 0.9.0)

Decided with the maintainer, 2026-12-07, wording approved
(`docs/api-gaps.md` item 4); built the same day. The old app's *Split
transaction* window, whose layout is QuickBooks'.

- [x] *Split* in the row's ▾ menu, above *Exclude*, and in its detail form,
      between *Exclude* and *Post*
- [x] The old app's large window: *Bank account*, *Date*, *Full bank
      description*, *Spent* or *Received*; then lines of *Category*,
      *Description*, *Amount* and a delete button
- [x] It starts with two lines, the first with the row's category; never
      under two, at most 100 (gl-node's limit)
- [x] *Category* is the row's own list, with *+ Add new*
- [x] Amounts are positive for the bank's direction; **changed:** a minus
      goes the other way (a $97 payout: $100 of sales, -$3 of fees). Added
      up with the decimal library
- [x] **changed:** *Add lines* starts the new line at what's left, and
      leaving an amount fills the last line with it when that one is empty
      (an amount is selected when entered, so typing replaces it)
- [x] *Reset*; *Split amount*, *Original amount*, *Difference* (red until
      zero)
- [x] *Memo*, for the whole transaction, sent as the narration: starts as
      the row's memo, or the bank description
- [x] *Split and post* is on once every line has a category and an amount
      and *Difference* is zero; toast *Transaction posted*
- [x] Accounts that open after the transaction (any line's, and the bank
      account's): one dialog for them all, *Open these accounts earlier?*:
      *Supplies opens on 12/02/2026, after this transaction (09/07/2026).
      Meals opens on 12/03/2026, after it too.*, with *Cancel* and *Open
      from 09/01/2026*; then it posts. gl-node's `notOpen` asks the same
      way for one the screen didn't know of. A refusal keeps the window
      open, with the lines
- [x] **changed:** closing with typed lines asks *Discard this split?*:
      *The lines you typed won't be kept.*, with *Keep editing* and
      *Discard*
- [x] A line's *Description* is saved with it (`ui-memo`, a new key, at
      most 1,000 characters) and shown under its account in the
      transaction window; lists and registers are unchanged
- [x] The Posted tab says *Split* for it, as it does now
- [x] *Post* on a row works as before, on a node before 0.9.0 too; *Split*
      there gets no message of its own
- [x] A *Project* column, after *Description*, once the company has
      projects (2026-12-16; `docs/parity/projects.md`, part 4). A row
      posted with a project is sent as a split of one line, so it too
      needs 0.9.0
- [ ] *From/To*, *Purpose* and *Files* on a line: **waiting** as above
- [x] Proof. bun test: the sums, minus lines, what's left. Playwright on
      Plaid's sandbox. Screenshots in light and dark. The window loads when
      *Split* is clicked; the page within 250 KB

## Posted tab

- [x] Rows: entries of the selected account booked from the feed, newest
      first, loaded when the tab opens
- [x] From `journalPage(account, linkPrefix: "plaid-", newestFirst:
      true)` (item 5; the maintainer, 2026-12-02: all of them): every entry
      the feed booked to the account, newest first as gl-node orders them,
      in pages as large as a request's weight allows, until `total`; no
      longer every entry of the account, picked by link in the browser.
      Search and the date filter work over them all, the pager shows 50
- [x] Columns: *Date*, *Bank description*, *Spent*, *Received*, *From/To*,
      *Match/Category* (the other account, *Split* when several; under
      it the projects its lines carry, 2026-12-16,
      `docs/parity/projects.md`, part 5), *Transaction Posted*, and for a key that may delete, the checkbox
      first and *Action* last (with *Undo*, 2026-12-15);
      comments: **left out**; *Purpose*: **waiting**
- [x] *Transaction Posted* link to the register: **waiting:** `register`
      and entry type metadata; shows the date until then
- [ ] Row expands: *Description* (*<account> shows this as <b>x</b>*) and
      *Memo*: **later**: the entry's payee and narration are the row's own
      text; *Undo* is in the row's *Action*
- [x] *Undo*: `docs/parity/editing.md`, part 4 (2026-12-15)
- [x] *Changed by bank* or *Removed by bank* on a row the bank changed or
      withdrew since it was posted, and only those from the header's count
      (`docs/parity/editing.md`, part 1b, built 2026-12-14)
- [x] Empty: *No posted transactions.*

## Excluded tab

Item 1, built on gl-node 0.7.0 (the maintainer, 2026-12-02: QuickBooks'
columns).

- [x] Rows: `ignoredBankTransactions(itemId, accountId)` for the selected
      account, the latest excluded first (gl-node's order), loaded when the
      tab opens, 1,000 a page until `total` (search works over them all;
      the pager shows 50)
- [x] Columns (QuickBooks' and the old app's): checkbox, *Date* (the
      bank's, `MM/DD/YYYY`), *Bank description* (the payee, with the bank's
      description in the small red uppercase line, as Pending), *Amount*
      (signed: money out negative), *Action*: *Undo*. When, by whom and why
      it was excluded (`ignoredAt`, `ignoredBy`, `reason`): **left out**
- [x] *Undo*: `restoreBankTransactions` for the row; it goes back to
      Pending (the inbox and the counts reload); toast *1 transaction moved
      back to Pending* (the old app's). A refusal shows gl-node's message
      (`BANK_INBOX_FULL`, `BANK_NOT_CONNECTED`, …). Shown where `me` allows
      `restoreBankTransactions`
- [x] A row gl-node kept no details of (excluded by a node before 0.7.0;
      `transaction` null, refused `NO_DETAILS`): its date, description and
      amount show a dash and it has no *Undo*. gl-node lists those only
      without `accountId`, so an account's tab shouldn't show any
- [x] Empty: *No excluded transactions.* (the old app's); loading: skeleton
      rows; failure: the connection message with *Try again*, as Posted
- [x] *Delete* (local rows in the old app): **left out**

## Selection bar

- [x] Dark sticky bar at the bottom when rows are selected: *N money out
      transactions -$x* / *N money in transactions $x* / *N transactions*;
      close (*Clear selection*); its buttons in the bar's own colours
- [x] Pending: *Post* (one `classifyBankTransactions` call for up to 200;
      toast *N transactions posted*, *K still need a category.*, or
      *Nothing was posted*; a refusal in gl-node's words) and *Exclude* (one
      `ignoreBankTransactions` call; *N transactions excluded*)
- [x] Posted: *Undo* (2026-12-15, `docs/parity/editing.md`, part 4);
      *Edit* and *New message* **left out**, disabled in the old app
- [x] Excluded: the same summary; *Undo* (one `restoreBankTransactions`
      call for up to 200): *N transactions moved back to Pending* (the old
      app's); some refused: *K couldn't be moved back:* and gl-node's
      message; none restored: *Nothing was moved back* with gl-node's
      message

## States and roles

- [x] No connected bank: as `docs/parity/banks.md` (approved wording)
- [x] A read key: gl-node keeps the inbox for keys that can book it
      (`bankInbox` needs a write key; `me` says so before asking). The
      cards show, with *Posted* as the one tab, open. **changed**
      2026-12-15: it used to open on *Pending (0)* with *Your key can't do
      this.*
- [x] Plaid not enabled on this node: the page says so instead of *Link
      account*

## Wording (gl-node 0.7.0)

The old app's or QuickBooks' where they have it; *new* where neither does.
Approved by the maintainer (2026-12-02).

| Where | Wording |
|---|---|
| Tab | *Excluded* (QuickBooks', the old app's) |
| Excluded, empty | *No excluded transactions.* (the old app's) |
| *Undo* on a row | toast *1 transaction moved back to Pending* (the old app's) |
| *Undo* on several | toast *N transactions moved back to Pending* (the old app's) |
| Some refused | the same toast, with *K couldn't be moved back:* and gl-node's message (new) |
| None restored (a row's or several) | error toast *Nothing was moved back*, with gl-node's message (new) |
| A card's bank balance | *Bank: $x* (QuickBooks', the old app's) |
| Its hover | *As of 12/01/2026, 3:04 PM, from <Bank>* (new) |

## Proof

On gl-node 0.7.0 (built 2026-12-02):

- [x] bun test: the counts from `waitingByAccount` (an account it doesn't
      list has 0); the selected account's rows from the first page, and
      when its own pages are needed; the Posted pages until `total`; the
      Excluded rows (a row with no details); the Undo toasts (all, some,
      none)
- [x] Playwright against a 0.7.0 build with Plaid's sandbox: a card's
      count and *Pending (N)* from gl-node; *Exclude* then the Excluded tab
      lists it, *Undo* puts it back in Pending with its count; the
      selection bar's *Undo* on two; Posted lists what the feed booked,
      newest first, and not a hand entry to the same account; a read key
      sees no Excluded tab; the card's *Bank: $x* and its hover. Budget:
      one request when the screen opens; first-load JavaScript 249.2 KB
      (after the generated client was split per `.graphql` file)

Built before:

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
