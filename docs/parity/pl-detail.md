# Parity: P&L Detail (step 16)

Status: checklist written 2026-12-01; decisions by the maintainer
(2026-12-01): QuickBooks' columns (no *Transaction type*), every line of
the period on one report, a line opens its entry, reached from Standard
Reports and the tabs, the chart's *Run report* and an *Account* filter.
The wording below approved by the maintainer (2026-12-01); the
questions at the end sent to the gl-node session and answered the same
day. The query and `periodBalance` it's built on (`9045b66`, `701b161`)
shipped in gl-node 0.7.0 (2026-12-02); built third of the 0.7.0 screens,
after Bank Transactions and the Transactions list (`docs/plan.md`).
Revisited 2026-12-03 against the 0.7.0 schema (no change to the query);
the layout changed to QuickBooks' one table (below). Built 2026-12-03.
QuickBooks' sections and the *Gross Profit* row added 2026-12-08
(`docs/parity/report-sections.md`).

Old app: `src/components/reports/pl-detail-page.tsx` (its frame, filters,
*Account* select, account blocks, *Total for*, *Net Operating Income* and
*Net Income*), `src/constants/reports.ts` (the *P&L Detail* row and tab,
`FileSearch`), `chart-of-accounts-page.tsx` (*Run report* for income and
expense accounts, `/reports/pl-detail?account=`). QuickBooks: its *Profit
and Loss Detail* columns (Date, Transaction type, Num, Name, Memo, Split,
Amount, Balance; there's no screenshot of it in
`docs/qbo-reference.md`), and *Run report* in the chart's Action column
(`chart-of-accounts.png`).

gl-node 0.7.0 (`docs/api-gaps.md` item 19; on main, `9045b66`):
`register(account: "Income", subaccounts: true, oldestFirst: true)` and
`registerPage` alike: every line on the account and the accounts under
it, grouped by account in tree order (each account's sub-accounts after
it, before its next sibling), oldest first within each; every row with
its `account`, `otherAccounts`, `entryMetadata`, `flag` and `exact`; and,
the next unit, `periodBalance`: the account's running sum from `from` up
to and including the row. Two aliased calls, Income and Expenses, beside
`incomeStatement(from, to)`, make the report in one request.

Marks: `[ ]` to build, `[x]` built and checked, **waiting:** a gl-node API,
**left out:** not backed, **later:** a later step.

## Route and frame

- [x] `/app/reports/pl-detail` (the old app's `/reports/pl-detail`, under
      `/app` with every report since 2026-12-02), in the shared report
      frame: *‹ Standard Reports*, the tab row, the title *P&L Detail*, the
      filter row, the report card with *Expand all* / *Collapse all* and
      *Print*; the card is wider than a statement's (1,120px, not 840px)
      for its seven columns
- [x] Standard Reports: a *P&L Detail* row (`FileSearch`) after Trial
      Balance, and a *P&L Detail* tab; the tabs keep the period
- [x] Card heading: *P&L Detail*, the company's label, the date line; with
      an account, *P&L Detail — Expenses › Office*

## Filters

- [x] *Report period*, *From*, *To*: the Profit and Loss's choices and
      default, in the address
- [x] *Account*: *All accounts*, then the income and expense accounts the
      Profit and Loss shows (by name, ` › ` between parts); one account
      shows it and the accounts under it; in the address (`?account=`)
- [x] An address naming an account that isn't an income or expense account
      the report shows: *All accounts*, as the old app ignored one it
      didn't know
- [x] **new** (the maintainer, 2026-12-07): *Dates* and *Account*, opened
      from the Reports list, come back as they were left, from the address
      and the tab's memory: see `docs/parity/app-shell.md`, *coming back
      to a page as it was left*

## The report

- [x] Sections as the Profit and Loss: *Income*, *Expenses*; accounts
      nested by their `:` parts as there, each collapsible
- [x] **changed** (the maintainer, 2026-12-03, wording approved): one
      table for the whole report, QuickBooks' (the old app gave each
      account its own table with its own headings): the column headings
      once at the top; each account a heading row, then its lines, oldest
      first, then *Total for <account>* with the report's own figure for it
      (`incomeStatement`), never the lines added up. Columns line up across
      every account
- [x] Its columns resize with the mouse, with the grey lines between them,
      as every table's (`docs/parity/app-shell.md`): *Memo* takes what's
      left; one set of widths for the whole report, kept for the tab's
      session
- [x] Columns, QuickBooks': *Date* (`MM/DD/YYYY`, a link that opens the
      entry), *No.* (the entry's `ui-ref`), *Payee*, *Memo* (the
      narration), *Split* (the entry's other account, or *-Split-* when it
      has several), *Amount*, *Balance* (the running total within the
      account from the period's start: `periodBalance`, never `balance`,
      which counts from the account's first entry; a currency with no line
      since the period began isn't in it, so figures are matched by
      currency, never by place in the list). Income and expenses shown
      positive, as on the Profit and
      Loss; a refund shows negative. *Transaction type*: **left out**
      (entries have none)
- [x] *Needs review* beside the date of an entry flagged `!`, as on the
      Transactions list and the register; *(rounded)* beside a balance
      gl-node rounded once
- [x] Parents and sections: *Total for <parent>*, *Total for Income*,
      *Total for Expenses*, as the Profit and Loss adds them (sums of one
      answer's rows, per currency, left out when the answer isn't exact);
      then *Net Operating Income* and *Net Income*, gl-node's own. With an
      account chosen, its blocks and their totals only (the old app left
      out Net Income then)
- [x] Every line of the period on one report: one request for most periods
      (each root up to the most its selection's weight allows beside
      `incomeStatement` and `accounts` in 4,096; computed from the
      exact selection, since a request over it is refused whole); past
      that, the next lines are asked for until `total` is reached, as the
      Transactions list does (7,300 lines a root in the first request with
      this selection, 8,500 before `accounts` joined it on 2026-12-08; on the 10,000-entry company, all dates take one more
      request for Income). A message under
      the card while it's still loading more: *Loading more lines…*
- [x] Empty: *No income or expense activity in this period.* (the old
      app's); loading: skeleton rows; failure: the connection message with
      *Try again*
- [x] A line opens its entry in the Transactions screen's dialog (read
      only), kept in the address (`&txid=`); the dialog loads when a line
      is opened, keeping the page within its budget

## Getting there

- [x] Chart of accounts: *Run report* in the *Action* column for income and
      expense accounts, where balance sheet accounts have *View register*
      (QuickBooks), for every key; it opens
      `/app/reports/pl-detail?account=<name>` for the Profit and Loss's
      default period
- [x] The chart's title-row *Run report* (a toast in the old app): **left
      out**

## For the gl-node session: the planned query

Asked 2026-12-01 and answered the same day (`docs/api-gaps.md` item 19):

- [x] **Order:** `oldestFirst: true` works with `subaccounts: true`; rows
      grouped by account in tree order, oldest first within each
- [x] **Balance from the period's start:** `RegisterRow.periodBalance`
      (`701b161`, in 0.7.0); `balance` keeps its meaning; a currency with
      no line since `from` isn't listed, so pair by currency
- [x] **Each row's fields:** `account` (new), `otherAccounts`,
      `entryMetadata`, `lineMetadata`, `flag`, `exact`
- [x] **Size:** 10,000 rows a page at most; a page weighs `max(512, limit
      ÷ 100 × (the selection's weight + 1))`; with `periodBalance`, about
      7,400 lines per root beside `incomeStatement` in one request; past
      that, `registerPage`'s `total`

## Proof

- [x] bun test: the blocks from the rows (accounts, parents, sections), the
      columns and signs, *-Split-*, the totals from one answer, paging until
      `total`
- [x] Playwright against a gl-node 0.7.0 build: Standard
      Reports and the tab; a year's report with its columns, running
      balances, *Total for* lines, Net Income; the *Account* filter and an
      unknown account; *Run report* from the chart; a line opening its
      entry; the 10,000-entry company (`@large-books`). Budget: one
      request; first-load JavaScript within 250 KB
