# Parity: Home

Status: checklist decided with the maintainer and built, 2026-12-08.

Old app: `src/components/home/home-greeting-screen.tsx` and
`dashboard-metrics.tsx` (the look). QuickBooks: `home-dashboard.png`,
`home-dashboard-cash-flow.png`, `home-widget-period-menu.png` and
`home-add-widgets-panel.png` (what sits where).

gl-node 0.9.0: `incomeStatements`, `accounts`, `balanceSheet`,
`connectedBanks`, `bankInbox` and `cashFlowStatements`.

Marks: `[ ]` to build, `[x]` built and checked, **left out:** not shown,
**waiting:** a gl-node API.

## The page (`/`)

- [x] *Home* is the rail's first item. It opens after sign-in and from the
      logo
- [x] *Good morning* (before 12), *Good afternoon* (before 18) or *Good
      evening*, with the person's first name: *Good afternoon, Ana!*
- [x] Shortcuts: *Reports* and *Accounting*, each only when the key may
      open it
- [x] *Create actions*: *Record expense*, *Add bank deposit*, *Write
      check*, *Journal entry*, *Add account*. Each shows only when the key
      may do it, so a read-only key has none
- [x] *Business at a glance*: *Profit & loss*, *Expenses* and *Bank
      accounts* in a row, *Cash flow* under them
- **Left out** (nothing behind them in gl-node): QuickBooks' *Business
      Feed*, the old app's AI card, its overdue notice and *Bulk paste
      import*

## Create actions

- [x] *Record expense*, *Add bank deposit* and *Write check* open the
      register with that type of row started. With several accounts, a
      menu asks which: bank accounts, and credit cards for an expense.
      With one, the register opens straight away
- [x] With no bank account, *Record expense*, *Add bank deposit* and
      *Write check* offer *Add a bank account first*
- [x] *Journal entry* opens the Journal Entry form
- [x] *Add account* opens the chart of accounts with *New account* open

## Period, comparison and currency

- [x] One period menu for *Profit & loss* and *Expenses*: the reports'
      periods, starting on *This year to date*, with *Custom dates*
- [x] *Compare to* beside it: *Same dates last year* (the start), *Period
      before*, *Custom dates*, *No comparison*
- [x] Custom dates have *From* and *To*. From after To says so and asks
      nothing
- [x] A currency menu, only when the books use several, starting on the
      one the most accounts have figures in. *Profit & loss*, *Expenses*
      and *Cash flow* show that currency

## Profit & loss and Expenses

- [x] *Profit & loss*: *Net profit*, gl-node's `net`; *Up* or *Down* and
      the percentage against the comparison; *Income* and *Expenses* with
      their bars; *View full report* opens the Profit and Loss for the
      same dates
- [x] *Expenses*: *Spending*, its change, a donut of the five largest
      accounts (top level, what's under them included) and *Other*, each
      with its amount; *View full report*
- [x] *Expenses* counts Cost of Goods Sold and Other Expenses, so Income
      less Expenses is the net
- [x] Income, Expenses and the donut are exact sums of one answer's rows.
      A rounded answer shows only gl-node's own figures
- [x] Nothing in the period compared with: *Nothing to compare*

## Bank accounts

- [x] Open accounts of type Bank or Credit Card, and accounts a connected
      bank imports to; *As of today*
- [x] A connected account: *Bank balance*, *In newGL*, *Updated … ago* and
      *<n> to review*, which opens it in Bank Transactions. Any other:
      *In newGL* only
- [x] *To review* shows only for a key that can post. A node without the
      company's banks shows *In newGL* only
- [x] Each account in its own currency; the card has no total
- [x] *Go to registers* lists the accounts and opens the one chosen

## Cash flow

- [x] *Today's cash balance*, and a chart of the cash at the end of each
      of the last 11 months and today, from `cashFlowStatements`. It
      doesn't follow the period menu
- [x] The figures can be read without the chart (a screen reader, and on
      hover or focus)
- [x] *View cash flow* opens the Statement of Cash Flows
- [x] Cash is what gl-node counts as cash: an account whose *Cash flow
      section* is Cash, one of type Bank, or one with no type that a
      connected bank account is mapped to on this node. Books made
      elsewhere, with no types and no bank, show *No cash yet.*

## Customize

- [x] *Customize* opens a side panel that shows, hides and moves up or
      down every part: the shortcuts row, the Create actions row and each
      action, and each card. The greeting always stays
- [x] *Reset to standard*, *Cancel*, *Save*
- [x] A hidden card's figures aren't asked for
- [x] The choices, the period, the comparison and the currency are kept in
      this browser, per company and person, and stay after signing out
- **Waiting:** the same on the server, outside the ledger file
      (`docs/api-gaps.md` item 25)

## States

- [x] Loading: skeletons the size of the cards; nothing moves
- [x] No entries: *No entries in this period.* on *Profit & loss* and
      *Expenses*; *No bank accounts yet.*; *No cash yet.*
- [x] A card that fails says so, with *Try again*; the others stay

## Requests

- [x] One request for everything but the cash chart, which has its own: a
      request can't hold both. This is the one screen that opens with two;
      its budget test allows them
- [x] The cards of the first request fail together; the cash chart fails
      apart

## Proof

- [x] bun test: the greeting, each comparison's dates, percentages, the
      donut's accounts, the currency chosen, the saved choices (kept,
      unknown ones ignored)
- [x] Playwright on a real 0.9.0 node: figures worked by hand and equal to
      the reports'; each action; a read-only key; several currencies;
      Customize kept after a reload and after signing out
- [x] Bank balances and *to review* on Plaid's sandbox
- [x] Screenshots in light and dark, and at phone width; within 250 KB
