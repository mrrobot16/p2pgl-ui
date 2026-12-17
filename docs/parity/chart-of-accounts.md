# Parity: chart of accounts (read-only)

Status: checklist written 2026-11-24; the read-only chart built 2026-11-28,
with the maintainer's answers on the type filter, the type column, P&L
balances and the currency column (2026-11-28).

Old app: `src/app/(app)/all-apps/chart-of-accounts/page.tsx`,
`src/components/settings/chart-of-accounts-page.tsx`,
`src/components/bank-register/add-account-modal.tsx`,
`src/lib/accounting/account-hierarchy.ts`, `src/constants/ui.ts`
(`ACCOUNT_CATEGORY_LABELS`).

gl-node: `accounts { name openedOn closedOn currencies }` for the list and
`balanceSheet(at: today)` for the balances, in one request (the `accounts`
query carries no balances). **changed:** the balance sheet, not
`trialBalance`, because it gives each balance per currency, where the
trial balance adds every currency into one figure (`docs/api-gaps.md`
item 11).

This first stage is read-only, as decided: creating, editing and closing
accounts come later, even where gl-node could already do part of it
(`openAccount`, `closeAccount`).

Marks: `[ ]` to build, `[x]` built and checked, **waiting:** a gl-node API,
**left out:** an old placeholder, **later:** a write action, out of this
read-only stage.

## Route and frame

- [x] `/app/chart-of-accounts` (the old `/all-apps/…`; see CLAUDE.md), page title *Chart of Accounts*, inside
      the All apps sub menu, listed under Accounting (which now shows on the
      rail); `/app` alone opens it, as the first page listed
- [x] Page header: breadcrumb *Accounting / Chart of accounts*, title
      *Chart of accounts*

## Breadcrumb row, right side

- [x] *Jump to Last* (green pill, the old app's look), for every key
      (decided with the maintainer, wording approved, 2026-12-11; the old
      app meant to remember an account but never did, so it always said
      none yet):
  - It scrolls the last account's row to the middle and lights it for 2
    seconds, as the old app; with reduced motion it jumps without
    scrolling smoothly. Focus goes to the row
  - The last account is the one whose *View register* or *Run report* was
    opened, whose *Edit* was saved, or which was just created (*New
    account*, *Create subaccount*, or *+ Add new* elsewhere)
  - Kept in this tab, one per company (`sessionStorage`); switching
    company never jumps to another's account
  - Hidden by the name or type filter: the filters clear to *All*, then it
    jumps. Under a collapsed parent: the parents open
  - Made inactive or no longer in the chart: toast *That account isn't in
    the chart anymore.*
  - None yet: toast *No account to jump back to yet* / *Open or edit an
    account first.* (the old app's)
  - Proof: bun test for what's remembered per company; Playwright for each
    action, the filter case, the inactive case and none yet
- [x] *Feedback*: **left out** (a toast saying it isn't available)
- [x] *Open in a new window* (`SquareArrowOutUpRight`): opens the same URL
      in a new tab
- [x] *Toggle full screen* (`Maximize`); toast *Full screen isn't available
      in this browser* when it fails

## Title row actions

- [ ] *Reconcile Dashboard*: **waiting:** reconciliation (after 014)
- [x] *Clean up* ▾: **left out** (toast *Clean up isn't available yet*)
- [x] *Run report*: **left out** (toast)
- [x] *New account*: step 14 (below)
- [ ] *Import accounts*: **waiting:** gl-node 0.11.0's `openAccounts`
      (`docs/api-gaps.md`, item 29); left out until then. A QuickBooks
      Online chart of accounts from its CSV export, read in the browser,
      with a preview before anything is opened. The checklist is decided
      with the maintainer first

## Toolbar

- [x] *Filter by name* (246px, search icon): the accounts whose full name
      holds the text, any case, with the rows above them for where they sit
      (their sums stay the whole chart's). **changed:** the placeholder says
      *name* only; *or number* waits for account codes (011 unit 3)
- [x] *Filter by account type* (All + the types): step 14 (below)
- [x] *-- Default Account Filter --* (the RightTool presets, stored in
      localStorage `newgl:chart-default-filter`): its useful groups join
      the type filter, with no second menu (step 29, below)
- [x] *Batch edit*: step 37 (below, *Batch edit*)
- [x] Export, Print, Settings icon buttons: **left out** (they do nothing
      in the old app)
- [x] Pager *Previous · 1 - N · Next*, with Previous and Next greyed (the
      whole chart on one page, as in the old app); N counts the accounts
      shown
- [x] **new** (the maintainer, 2026-12-07): The search and the type filter
      come back as they were left, from the address and the tab's memory:
      see `docs/parity/app-shell.md`, *coming back to a page as it was
      left*

## Table

- [x] Fixed layout, min 1000px, scrolls sideways; 48px header and rows;
      hairline dividers between columns; row hover colour. Columns *Name*,
      *Account type*, *Detail type*, *Currency*, *Balance*, *Bank balance*
      (widths set in step 29)
- [x] Selection checkboxes: **left out** while nothing uses a selection
      (batch actions are **later**; the old app's selection did nothing)
- [x] *Name*: the account's last segment, indented by depth (1.25rem per
      level), with a collapse chevron when it has children (*Expand <name>*
      / *Collapse <name>*). The bold root rows (Assets, Liabilities,
      Equity, Income, Expenses) went in step 29 (below)
- [x] *Account type* and *Detail type*: step 14 (below); blank for an
      account without them. The tags, *Set type* and the sort arrows: step
      29 (below)
- [x] *Currency* (QuickBooks): the account's currencies (`USD`, `USD,
      EUR`), *Any* when it takes any; blank on a row that is no account
      (the maintainer, 2026-11-28)
- [x] *Balance* header (**changed** from *QuickBooks balance*, plan question
      3, answered). Balance sheet accounts only, as QuickBooks (the
      maintainer, 2026-11-28; the old app showed one for every account):
      the balance as of today from `balanceSheet`, per currency, Liabilities
      and Equity shown positive; a row with rows under it shows its own plus
      theirs, the accounts the chart lists (an exact sum of one answer, left
      out when the answer isn't exact); `$0.00` in the account's one
      currency for none, `0.00` when it takes several or any. Income and
      expense accounts are blank. `Equity:Net-Income` is no account and
      isn't listed
- [x] *Bank balance*: the bank's own balance (step 29, below)
- [x] *Action* column: step 14 (below); the old header's green *New* tag
      is left out
- [x] Order: by type, as the old app and QuickBooks: step 29 (below)
- [x] Closed accounts (`closedOn` set) are left out, as the old app leaves
      out archived ones

## Row actions

- [x] *View register*: built in step 15 (`docs/parity/register.md`)
- [x] *Run report* for income and expense accounts (P&L Detail for that
      account): built in step 16 (`docs/parity/pl-detail.md`)
- [x] ▾ menu: *Edit*, *Create subaccount*, *Make inactive*: step 14
      (below); *Link account* (disabled in the old app): **left out**
- [ ] *Reconcile* in the ▾ menu: **waiting:** reconciliation

## States

- [x] Loading: *Loading…* in the table body
- [x] Error: the message in red in the table body, with *Try again* (the
      shared connection messages)
- [x] Empty ledger: the table with no rows and the pager at *0*
- [x] **changed:** an account holding several currencies shows each
      balance with its currency

## Proof

- [x] bun test: the rows (roots, rows for path segments, order), sums of a
      row and those under it, P&L accounts blank, no sums when inexact, the
      zero's currency, collapse, name filter, closed accounts left out
- [x] Playwright against the small seeded company: `/app` and the rail open
      the chart; every open account listed, nested, with currency and
      balance; balances equal gl-node's `account(name, at)` for a sample;
      filter by name; collapse and expand; new window and full screen.
      Budgets on the 10,000-entry company: one request; 231.4 KB first-load
      JavaScript. Run against a debug gl-node build

## Step 14: accounts on gl-node 0.6.0 (write)

Checklist written 2026-11-30 with the maintainer's answers (2026-11-30: one
name, made from what's typed, never renamed; *As of* on every new account;
*Make inactive* refused while a balance sheet account holds money; one,
several or any currency); the wording below approved 2026-11-30.

QuickBooks' *New account* panel (`chart-of-accounts-new-account-panel.png`)
in the old app's look (its `add-account-modal.tsx`, the 640px side panel,
and its list of QuickBooks' 15 account types and their detail types).
gl-node: `openAccount(name, date, currencies, metadata)`,
`updateAccount(name, metadata)` (only the keys given change; empty clears
one), `closeAccount(name, date)`, `accounts { metadata }`, and
`appendTransaction` for an opening balance. The account's metadata, all
`ui-` keys: `ui-id` (a UUID, given when it opens), `ui-type` (the type's
key: `bank`, `credit-card`, …), `ui-detail-type` (the detail type's words),
`ui-description`. Every change needs a key whose `allowedFields` lists it
(write keys and up); without it, the buttons and menus aren't shown.

### New account (`New account`, top right)

- [x] The side panel *New account*, fields in QuickBooks' order:
  - *Account name\**: under it *Full name: Expenses:Office-Supplies*, kept
    up to date. The name is made from what's typed: accents dropped, every
    run of other characters a hyphen, the first letter a capital
    (Beancount's form). *Enter the account's name.*; *Use letters or digits
    in the name.*; *There's already an account named <full name>.* (closed
    ones included: a name is never used twice; one differing only in case
    counts as taken, as nobody could tell the two apart)
  - *Account type\**: QuickBooks' 15 types under *Asset*, *Liability*,
    *Equity*, *Income*, *Expense*, each with its one-line description; the
    type decides the name's root (Bank → `Assets`, Credit Card →
    `Liabilities`, Cost of Goods Sold → `Expenses`, …)
  - *Detail type\**: the type's list (QuickBooks' own), its first chosen
  - *Make this a subaccount*, then *Parent account*: the open accounts
    under the same root
  - *Opening balance* (balance sheet types only) and *As of* (every type,
    today by default), with *We'll start tracking from 03/01/2026
    onwards.*; the account opens on that date, and entries before it can't
    use it
  - [x] **changed** (the maintainer, 2026-12-02, approved; after a bank transaction
    of September couldn't be posted to an income account made in
    December): *As of* for balance sheet types only, as QuickBooks asks it
    only with an opening balance. Income, Other Income, Cost of Goods
    Sold, Expenses and Other Expense accounts open on January 1, 1970,
    with no *As of* field and no *We'll start tracking from* line, so any
    entry, however old, can use them
  - [ ] Moving an existing account's opening date earlier
    (`openAccountEarlier`): not in the chart of accounts for now (the
    maintainer, 2026-12-02); Bank Transactions offers it where it's needed
  - *Currency*: the currencies the books' accounts use, each a checkbox
    (the most used one ticked; *USD* for empty books), *Another currency*
    (a code such as `CAD`, added to the list), and *Any currency*, which
    clears the others. An opening balance is in one of the ticked ones,
    chosen beside it
  - *Description*
- [x] The preview, as QuickBooks: *Balance Sheet* or *Profit and Loss*,
      *Active accounts as of <today>*, the root's open accounts with the
      new one marked *New account preview*, in place
- [x] *Cancel* / *Save*; toast *<Account> created*
- [x] Save opens the account (`openAccount`, on *As of*, with its
      currencies, none for any, and its metadata). With an opening balance:
      `Equity:Opening-Balances` opens on *As of* too if it isn't there, and
      the entry *Opening balance* is written on that date: the amount to
      the account (an asset's as a debit; a liability's or equity's as a
      credit), the other side to `Equity:Opening-Balances`. If the account
      opens but the entry is refused: *<Account> was opened, but its
      opening balance wasn't booked: <why>. Enter it as a journal entry.*
- [x] **Left out:** *Lock account* (nothing backs it), QuickBooks' *Save* ▾
      (*Save and new*), *Video tutorials*; *Import accounts* waits for
      gl-node 0.11.0 (*Title row actions*)

### The row menu (▾ in a new *Action* column)

- [x] *Edit*: the same panel, *Edit account*. *Account name* read-only,
      with *An account's name can't be changed: every entry uses it.*
      (**changed** 2026-12-12: the name shown can be changed, *Names
      shown* below);
      *Account type* among those of the same root; *Detail type*;
      *Description*. No opening balance, date or currency. *Save changes*:
      `updateAccount` with the keys that changed (an emptied description
      clears it); toast *Changes saved*. An account made outside the app,
      with no type, gets one here
- [x] *Create subaccount*: *New account* with *Make this a subaccount*
      ticked, the parent chosen, and its type and detail type copied
- [x] *Make inactive*:
  - a balance sheet account holding money today (any currency): refused,
    *<Account> still holds $1,150.00. Move it to another account first.*
  - one with open subaccounts: refused, *Make its subaccounts inactive
    first.*
  - otherwise asks *Make <Account> inactive?* / *It closes today and leaves
    the chart. Its entries stay in the books.* [*Make inactive*];
    `closeAccount` dated today; toast *<Account> is inactive*
- [x] *View register* and *Run report*: steps 15 and 16; *Reconcile*:
      **waiting:** reconciliation; showing inactive accounts and *Make
      active*: **later**

### The chart

- [x] *Account type*: the type's name (*Bank*, *Credit Card*, …); blank for
      an account without one
- [x] *Detail type*: the detail type's words; blank without one
- [x] *Filter by account type*: *All* and the 15 types; an account without
      a type shows under *All* only
- [x] The *Action* column with ▾, for keys that may change accounts

### Bank Transactions

- [x] The *Import to* list's *+ Add new* (QuickBooks): *New account* with
      *Bank* chosen (*Credit Card* for a credit account), and once saved,
      the new account in that row's *Import to*
- [x] *Cash flow section* in *New account* and *Edit account*, for balance
      sheet accounts (2026-12-08): `docs/parity/cash-flows.md`

### Proof

- [x] bun test: names from what's typed (accents, other characters, a
      capital, taken whatever the case), currency codes and the most used
      one, the types and their roots, the metadata kept and what changed,
      the save flow (Opening Balance Equity opened once, a debit for an
      asset and a credit for a liability, any currency, refusals before
      and after the account opens), Make inactive's refusals, the type
      filter
- [x] Playwright, each on a company of its own: New account's full name,
      As of, preview, type and description in metadata and its UUID, a
      taken name and one with no letters; opening balances for a bank and
      a card against Opening Balance Equity; another currency and Any
      currency; Edit within the root (an account made outside the app gets
      a type), the type filter; Create subaccount; Make inactive refused
      while it holds money, then a closed subaccount whose name can't be
      used again; a read key's chart; on Bank Transactions, *+ Add new*
      choosing the new account in the row. Budget: the chart 244.5 KB
      first-load JavaScript (6.8 KB more: the type list for its column and
      filter; the panel loads on a click), Bank Transactions 248.9 KB
      (0.2 KB more)

## Names shown

Decided with the maintainer, wording approved, 2026-12-12. A typed name
becomes a Beancount name (accents dropped, every space or symbol a
hyphen: *Office Supplies* is `Office-Supplies`), and every screen showed
that. Now the screens show the name as typed, kept in `ui-name` (the key
gl-node's README uses for it); the Beancount name never changes.

- [x] *New account* keeps the name as typed (trimmed) in `ui-name`; the
      Beancount name is still made from it, and *Full name:
      Assets:Main:Petty-Cash* stays under it
- [x] An account with no `ui-name` (older, or made outside the app), and a
      heading that's no account: hyphens shown as spaces
      (`Opening-Balances` is *Opening Balances*)
- [x] The name shown everywhere: the chart, pickers, registers, reports,
      Home, the bank cards and *Import to*, the transaction window, the
      journal form, toasts and questions (*Petty Cash created*, *Make Petty
      Cash inactive?*)
- [x] *Edit account*: *Account name* can be changed, with under it: *In the
      books as Assets:Main:Petty-Cash. A new name shows on every screen;
      the books keep this one.* Saved with `updateAccount` (`ui-name`);
      toast *Changes saved*
- [x] Refused: *Enter the account's name.* / *An account's name can't
      contain a colon.* / *There's already an account named Rent under
      Office.* (any case, under the same parent) / *There's already an
      account in the books as Assets:Main:Petty-Cash.*
- [x] The Chart of accounts: hovering a name shows its Beancount name
- [x] Search and pickers match either name, any case
- [x] *Export CSV* and printed reports use the name shown, with its path;
      *Paste Excel* takes either name
- [x] The `.bean` download is unchanged
- [x] Proof: bun test for the name shown, the fallback, the refusals and
      matching; Playwright for *New account*, a rename seen in a register, a
      report and a picker, the refusals, a read key, and an account made
      outside the app

## Batch edit

Decided with the maintainer, wording approved, 2026-12-13. The old app's
*Batch edit*: every account's name a text box at once, saved together.
Possible since *Names shown* (step 36): a name changes in `ui-name`, never
in the books.

- [x] *Batch edit* (a pencil and the words) on the toolbar's right, for a
      key `me` allows `updateAccount`; hidden while editing
- [x] Each account row shown (the name and type filters apply, inside
      expanded parents) gets a text box with its name as shown; headings
      that aren't accounts stay text. Filters, collapse and expand still
      work; names typed in rows they hide are kept
- [x] While editing, *New account*, *Jump to Last*, the row menus and links
      are hidden
- [x] Kept in view at the bottom: *Cancel* and *Save*. *Cancel* drops
      what's typed at once. With names typed, a link in the app asks
      *Discard your changes?* (*Keep editing* / *Discard*); reload or
      closing the tab gets the browser's own *Leave site?*; Back and
      Forward drop them (Next's router can't hold them up; the maintainer,
      2026-12-13). In a box, Enter is *Save* and Escape is *Cancel*
- [x] *Save* checks every changed name first: *Enter the account's name.* /
      *An account's name can't contain a colon.* / *There's already an
      account named Rent under Office.*, against the names as they'd be
      after saving (two rows typed alike under one parent are refused; two
      names swapped aren't). Each under its box; nothing is sent until all
      pass
- [x] One `updateAccount` (`ui-name`) per name changed; the Beancount names
      stay. Toast *Updated 3 accounts* (*Updated 1 account*); none changed:
      *Batch edit* closes, no toast
- [x] Failing partway: error toast *Updated 3 of 5 accounts* with gl-node's
      words; *Batch edit* stays on with the rest still typed
- [x] *Jump to Last* isn't changed by it
- [x] Proof: bun test for the checks (a clash between two rows, a swap,
      unchanged rows sent nothing); Playwright for two renames seen in a
      register and a picker, the refusals, *Cancel*, filters keeping what's
      typed, and a read key with no *Batch edit*

## Step 29: by account type

Checklist decided with the maintainer, 2026-12-08; built 2026-12-08.

QuickBooks' flat list in type order (`chart-of-accounts.png`), as the old
app's. gl-node 0.9.0: what the chart asks today, and `connectedBanks` for
the bank balances, in the same request.

### The list

- [x] No root rows. The accounts in type order: Bank, Accounts receivable,
      Other Current Assets, Fixed Assets, Other Assets, Accounts payable,
      Credit Card, Other Current Liabilities, Long Term Liabilities,
      Equity, Income, Cost of Goods Sold, Expenses, Other Income, Other
      Expense; by name within a type
- [x] Subaccounts stay indented under their parent, and parents collapse. A
      part of a name that is no account is a heading, as today
- [x] An account is listed by its own type; with none, by its nearest
      parent's; a type of another root counts as none (the reports' rule,
      `docs/parity/report-sections.md`)
- [x] With no type at all: an asset or a liability after the last type of
      its root; income after Income and expenses after Expenses, as the
      Profit and Loss counts them
- [x] A subaccount whose type differs from its parent's is listed with its
      own type, under the parent's name repeated as a heading. Each is
      summed, opened and closed apart
- [x] Beside the type, a tag: *BAL* (green) for a balance sheet account,
      *P&L* (blue) for the others, by the root, so an account with no type
      has one too
- [x] An account with no type of its own shows *Set type* in the *Account
      type* column, for a key that can edit accounts; it opens *Edit
      account*
- [x] *Bank balance*: for an account a connected bank imports to, the
      bank's own balance, a liability's turned positive, with *As of …* on
      hover; blank for the others, and on a node without the company's
      banks

### Sorting

- [x] Arrows on *Name*, *Account type*, *Detail type*, *Currency*,
      *Balance* and *Bank balance*. A click sorts up, another down, a third
      goes back to type order
- [x] Subaccounts stay under their parent, sorted among themselves. The
      others are sorted together, whatever their type; *Account type* goes
      by the type a row is listed under
- [x] Blanks go last either way. Balances in several currencies are sorted
      by currency, then amount: nothing is converted. A `0.00` with no
      currency of its own counts as the books' most used one
- [x] Screen readers hear how a column is sorted (`aria-sort`)

### The type filter

- [x] *All*, then the groups *Balance sheet accounts*, *Profit and loss
      accounts*, *Current Assets* (Bank, Accounts receivable, Other Current
      Assets), *Current Liabilities* (Accounts payable, Credit Card, Other
      Current Liabilities), *Payroll Expenses* (Expenses with a payroll
      detail type) and *No type*, then the 15 types
- [x] It goes by the type an account is listed under, so a subaccount with
      no type is found under its parent's. *No type* finds every account
      with no type of its own
- [x] The sort and the filter come back as they were left
      (`docs/parity/app-shell.md`)

### A subaccount has its parent's type

QuickBooks' rule; the detail type may differ. The parent's type is its own,
or its nearest parent's.

- [x] *New account*, wherever it opens: *Parent account* lists the open
      accounts of the type chosen, and those with no type
- [x] *Edit account* on a subaccount whose parent has a type: only that
      type is offered, with *A subaccount has its parent's type.* One that
      already differs keeps its type until it's changed; one with no type
      starts on its parent's
- [x] *Edit account* on a parent, its type changed while subaccounts have
      another: *Change 3 subaccounts too?* / *They'll be Bank, like
      Assets:Bank.* [*Change them*], or *Cancel*, which saves nothing. They
      get its type and detail type, inactive ones included; those with no
      type of their own stay as they are, and follow it
- [x] The subaccounts are saved first and the parent last, so if a save
      fails partway the panel says so (*1 of 3 subaccounts changed, and
      Bank wasn't. … Save again to finish.*) and saving again finishes it

### Proof

- [x] bun test: the order, accounts with no type, a type of another root,
      mixed types and their sums, each sort both ways with blanks and
      several currencies, each filter, the parents offered, the
      subaccounts a change reaches
- [x] Playwright on a real 0.9.0 node: the list, tags and *Set type*; a
      sort and a filter kept after leaving and coming back; the parents
      offered; a parent's change reaching its subaccounts, and cancelled;
      a read-only key
- [x] Bank balances on Plaid's sandbox
- [x] Screenshots in light and dark; one request; within 250 KB
