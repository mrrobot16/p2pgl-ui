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

- [ ] *Jump to Last* (green pill): **later**; it jumps to the account last
      opened or edited, and nothing can be opened or edited yet
- [x] *Feedback*: **left out** (a toast saying it isn't available)
- [x] *Open in a new window* (`SquareArrowOutUpRight`): opens the same URL
      in a new tab
- [x] *Toggle full screen* (`Maximize`); toast *Full screen isn't available
      in this browser* when it fails

## Title row actions

- [ ] *Reconcile Dashboard*: **waiting:** reconciliation (after 014)
- [x] *Clean up* ▾: **left out** (toast *Clean up isn't available yet*)
- [x] *Run report*: **left out** (toast)
- [ ] *New account* split button and *Import accounts*: **later**
      (and **waiting:** account categories for the type field)

## Toolbar

- [x] *Filter by name* (246px, search icon): the accounts whose full name
      holds the text, any case, with the rows above them for where they sit
      (their sums stay the whole chart's). **changed:** the placeholder says
      *name* only; *or number* waits for account codes (011 unit 3)
- [ ] *Filter by account type* (All + the 13 types): **waiting:** account
      categories; left out until then (the maintainer, 2026-11-28)
- [ ] *-- Default Account Filter --* (the RightTool presets, stored in
      localStorage `newgl:chart-default-filter`): **waiting:** account
      categories and detail types
- [ ] *Batch edit*: **later**
- [x] Export, Print, Settings icon buttons: **left out** (they do nothing
      in the old app)
- [x] Pager *Previous · 1 - N · Next*, with Previous and Next greyed (the
      whole chart on one page, as in the old app); N counts the accounts
      shown

## Table

- [x] Fixed layout, min 1000px, scrolls sideways; 48px header and rows;
      hairline dividers between columns; row hover colour. Columns *Name*,
      *Account type*, *Detail type*, *Currency*, *Balance*, *Bank balance*
      (30 / 17 / 15 / 10 / 15 / 13 %)
- [x] Selection checkboxes: **left out** while nothing uses a selection
      (batch actions are **later**; the old app's selection did nothing)
- [x] *Name*: the account's last segment, indented by depth (1.25rem per
      level), with a collapse chevron when it has children (*Expand <name>*
      / *Collapse <name>*). **changed:** each root (Assets, Liabilities,
      Equity, Income, Expenses) is a row of its own above its accounts, in
      bold: the old app's names had no root, ours start with it, and with
      no account type yet the root is what tells two *Other* accounts apart
- [ ] *Account type* (with the sort arrow): **waiting:** account
      categories; blank until then (the maintainer, 2026-11-28)
- [ ] *Detail type*: **waiting:** account detail types; blank until then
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
- [x] *Bank balance*: `--` for every account, as in the old app;
      **waiting:** the bank's own balance (`docs/api-gaps.md` item 3)
- [x] *Action* column: **left out** while every row action waits (below);
      the old header's green *New* tag goes with it
- [ ] Order: the old app sorts by its 13 types (Bank, A/R, Other Current
      Assets, …); **waiting:** categories. Until then by root (Assets,
      Liabilities, Equity, Income, Expenses) and then by name (built)
- [x] Closed accounts (`closedOn` set) are left out, as the old app leaves
      out archived ones

## Row actions

- [ ] *View register*: **waiting:** `register` (011 unit 6)
- [ ] *Run report* for income and expense accounts (P&L Detail for that
      account): **waiting:** P&L Detail (011 unit 7)
- [ ] ▾ menu: *Link account* (disabled in the old app): **left out**;
      *Edit*, *Create subaccount*, *Make inactive (won't reduce usage)*:
      **later**; *Reconcile*: **waiting:** reconciliation
- [x] With every row action waiting, the Action column is left out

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
