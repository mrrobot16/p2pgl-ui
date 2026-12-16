# Parity: reports

Status: checklist written 2026-11-24, report totals ruled on 2026-11-27
(gl-node session). Built: Standard Reports, the shared frame and the Trial
Balance (2026-11-27), the Balance Sheet with its period (2026-11-27), the
Profit and Loss (2026-11-27), *Display columns by*, *Compare to* without
its change columns, and drill-down (2026-11-28). The change columns
come in step 13 (ruled 2026-11-30, `docs/api-gaps.md` item 12).
**Moved to `/app/reports` (the maintainer, 2026-12-02):** every report
lives under `/app`, in its own report frame, not the All apps frame; the
old app's `/reports` addresses are dropped (they open the 404 page).

Old app: `src/app/(app)/reports/*`, `src/components/reports/reports-page.tsx`
(Profit and Loss, Balance Sheet), `trial-balance-page.tsx`,
`report-section.tsx`, `report-account-rows.tsx`,
`src/lib/accounting/account-hierarchy.ts`, `drill-down.ts`,
`src/constants/reports.ts`, `src/constants/ui.ts`.

gl-node: `trialBalance(at)`, `balanceSheet(at)`, `incomeStatement(from, to)`,
`journal(account, from, to, limit, offset)`. The old app built every report
in the browser from all postings; here gl-node computes them, so the
screens group and format what it returns.

Marks: `[ ]` to build, `[x]` built and checked, **waiting:** a gl-node API,
**left out:** an old placeholder, **changed:** must differ.

## Standard Reports (`/app/reports`)

- [x] Title *Standard Reports* (24px semibold), page padding 20px
- [x] A plain list (max width 576px, row dividers), each row the report's
      name and a small trailing icon, link colour on hover
- [x] Rows: Profit and Loss (`BarChart2`), Balance Sheet (`Scale`), Trial
      Balance (`ListChecks`)
- [x] Statement of Cash Flows (`ArrowLeftRight`), after the Balance Sheet:
      `docs/parity/cash-flows.md`
- [x] P&L Detail: step 16 (`docs/parity/pl-detail.md`), on `register`
      with sub-accounts (`docs/api-gaps.md` item 19, done)
- [x] By Payee: step 38 (`docs/parity/by-payee.md`), on gl-node 0.10.0's
      `groupedIncomeStatement`
- [ ] A/R & A/P Aging: **waiting:** the store (015). Hidden until then
- [x] *Reports* on the side rail (`BookOpen`, as the old app), active on
      every `/app/reports` page
- [x] QuickBooks' Standard reports page (collapsible groups, favourite
      stars, a search box, the Custom and Management reports sub-menu):
      **left out** while there are seven reports (By Payee the sixth,
      2026-12-15; By Project the seventh, 2026-12-16); the old plain list
      stays
- [x] **new** (the maintainer, 2026-12-07): Each report's filters, opened
      from this list, come back as they were left, from the address and
      the tab's memory: see `docs/parity/app-shell.md`, *coming back to a
      page as it was left*

## Shared report frame

- [x] Breadcrumb *‹ Standard Reports* (link)
- [x] Tab row of the backed reports; the current one underlined; tabs keep
      the period in their link
- [x] Page title, then the filter row (`header-filters`)
- [x] Report card: max 840px, centred, hairline border; a toolbar row at
      its top (QuickBooks): *Expand all* / *Collapse all* on the left, the
      *Print* button (secondary, small) on the right, both hidden when
      printing. QuickBooks' Compact / Normal view, refresh, email, export
      and more menu: **left out** (the old app has none of them; email and
      export need gl-node)
- [x] Card heading, QuickBooks' order: the report's name, then the active
      company's label, then the date line. **changed:** the old app put the
      label first and showed a placeholder, *John Doe* (plan question 3,
      answered). The label is the ledger name until `me` ships
- [x] Column header row: *Account*, then the value columns (QuickBooks;
      the old app left the first header blank)
- [x] Sections are collapsible rows (chevron, Enter and Space toggle);
      accounts nest by their `:` segments with per-level indent; a parent
      with children collapses its subtree
- [x] A parent, as QuickBooks shows it: a heading row (its own amount on
      it, if it has a row from gl-node), its children, then *Total for
      <parent>*. Collapsed, a section or parent shows its total on its own
      heading row and no total row (QuickBooks; the old app showed parents
      with their own amount only and no subtotal)
- [x] Footer under the table: *Accrual basis* | the date and time the
      answer arrived (QuickBooks). *Add note*: **left out** (needs storage)
- [x] A row from gl-node is one account's own postings: a parent's row
      doesn't include its children, and an account with no postings in the
      range has no row. A parent's subtotal is its own row (if any) plus
      every row under it; a parent with no row (an account without postings,
      or a path segment that is no account) is a heading the UI draws, shown
      only when a row sits under it
- [x] Totals and subtotals are exact sums (`big.js`) of the rows of one
      answer, per currency, in stored signs (Assets and Expenses positive;
      Income, Liabilities, Equity negative); the sign is flipped for display
      only, after adding up (`docs/plan.md`, *Report totals*)
- [x] Amounts as `$1,234.56`; rows with zero left out
- [x] Filters live in the URL, so a report can be shared and reloaded.
      **changed:** the address changes through `history.replaceState`
      (which `useSearchParams` follows), not `router.replace`: in the
      static export a search-only `router.replace` never commits
- [x] Loading: the card with its heading and skeleton rows; an error: the
      message in the card, with *Try again*; an empty ledger: the sections
      with no rows and zero totals, as the old app shows (`0.00` with no
      currency sign: empty books name no currency). The Trial Balance
      leaves out a section with no rows, as the old one did
- [x] **changed:** amounts are exact decimals from gl-node; a report
      gl-node marks `exact: false` shows its rows with no totals the UI
      would add up (gl-node's own `totalDebit`, `totalCredit` and `net`
      still show), and a note that figures were rounded once
- [x] **changed:** more than one currency: each figure is shown with its
      own currency, one line each; totals per currency, never converted
      (the old app was USD only)
- [x] Every total comes from one answer; figures from two requests are
      never mixed (each column of a columnar report is its own answer)

## Trial Balance (`/app/reports/trial-balance`)

- [x] *As of* date field, default today, in the URL as `?asOf=`
- [x] Date line *As of YYYY-MM-DD*
- [x] Columns: *Account*, *Debit*, *Credit*
- [x] Sections Assets, Liabilities, Equity, Income, Expenses, each with
      *Total for <section>* in both columns; a section with no rows is left
      out
- [x] Bottom *Total* row (debit and credit totals from gl-node)
- [x] Amounts with their currency (step 13, below; until then without a
      sign, as gl-node 0.5.0 named none)
- [x] The red notice when debits and credits differ: **left out.**
      gl-node refuses an unbalanced transaction, so the totals differ only
      through a conversion, a rounded figure or 28-digit dust, never an
      entry typed wrong (gl-node session, 2026-11-27; `docs/plan.md`,
      *Report totals*)
- [x] An account with debit 0 shows `0.00` in that column, as the old app
- [x] Rows from `trialBalance(at)`; section from the account's root
      (**waiting:** account categories only for finer grouping, which the
      old trial balance doesn't use)
- [x] Clicking an amount: **left out** (the old trial balance's drill does
      nothing)

## Balance Sheet (`/app/reports/balance-sheet`)

- [x] Filters: *Report period* (presets below), *From*, *To*; editing a
      date switches the period to Custom. The balance sheet is as of *To*
      (*From* matters for drill-down); with no *To*, as of everything in
      the books (`balanceSheet(at: "9999-12-31")`), and the date line says
      *All dates*
- [x] *Display columns by*, *Compare to*: shared with the Profit and Loss
      (below)
- [x] Date line *As of <Month D, YYYY>*
- [x] Assets section: rows from `balanceSheet(to).assets`, *Total for
      Assets*
- [x] Inside Assets, *Current Assets* › *Bank Accounts* with its total,
      other current assets, *Total for Current Assets*, then *Fixed Assets*
      with its total, and the liabilities' groups:
      `docs/parity/report-sections.md` (built 2026-12-08)
- [x] *Liabilities and Equity* section with nested *Liabilities* (total)
      and *Equity* (rows, *Net Income* row, *Total for Equity*), then
      *Total for Liabilities and Equity*
- [x] No "out of balance" warning from assets + liabilities + equity: with
      a transaction that changes currency, the per-currency sums are
      uneven by design (gl-node session, 2026-11-27)
- [x] Net Income: **changed:** gl-node puts the books' whole net income in
      equity as `Equity:Net-Income`; the old app showed net income from the
      period's *From* date to *To*. Shown as the *Net Income* row (not as an
      account row), with gl-node's figure, so the sheet balances to the
      cent
- [x] *Retained Earnings* (income before this fiscal year) split from *Net
      Income* (this fiscal year), as QuickBooks shows, once a fiscal year
      start is set (step 13, below)
- [x] Drill-down from an amount (below)

## Profit and Loss (`/app/reports/profit-loss`)

- [ ] Same filters as the Balance Sheet, plus *Accounting method* (Cash /
      Accrual): **waiting:** invoices and bills (015); cash and accrual
      differ only for them, so the toggle is left out until they exist,
      and the card says *Accrual basis*
- [x] *Report period*, *From* and *To* as the Balance Sheet's; the period
      goes with the tab between the two
- [x] Date line: the range (*January 1-November 24, 2026*), *All dates*
      when neither date is set. **changed:** across two years the first
      date keeps its year (*December 1, 2025-January 31, 2026*; the old
      app dropped it), and a range open at one end reads *From March 1,
      2026* or *Through March 31, 2026* (the old app showed the bare date)
- [x] *Income* section (rows, *Total for Income*), *Gross Profit* row,
      *Expenses* section (rows, *Total for Expenses*), *Net Operating
      Income*, *Net Income*
- [x] *Net Income* is gl-node's `net`, never a sum the UI made. With no
      Cost of Goods Sold, *Gross Profit* is *Total for Income*; with no
      other income or expenses, *Net Operating Income* is `net`. Those
      sections: `docs/parity/report-sections.md` (built 2026-12-08)
- [x] From `incomeStatement(from, to)`; an open end asks from
      `0001-01-01` or to `9999-12-31`, so *All dates* takes in everything
      in the books (gl-node takes both)
- [x] Both sections show when empty, with `0.00` totals and Net Income
      (a range with *From* after *To* takes in nothing, as the old app)
- [x] Drill-down from an amount (below)

## Report period presets (P&L and Balance Sheet)

- [x] This year to date (default), All dates, Today, Yesterday, This week
      (from Monday), This month, This quarter, This year, Last week, Last
      month, Last quarter, Last year, Custom
- [x] URL: `reportPeriod`, `from` and `to` only for Custom (either may be
      missing: open at that end); defaults left out of the URL; unknown
      values fall back to the default. `displayColumnsBy` and `compareTo`
      come with those filters
- [x] Tabs carry the period only between reports that take one (Balance
      Sheet, Profit and Loss); the Trial Balance's tab carries no period,
      and its *As of* date stays its own

## Display columns by

- [x] Weeks, Months, Quarter, Years: one column per period across the
      range, clipped at its edges, at most 60, labelled *Nov 3*, *Nov 2026*,
      *Q4 2026*, *2026*; weeks run seven days from the range's first day,
      as the old app. Balance Sheet columns are as of each period's end,
      with no *Total* (its date line then shows the range)
- [x] P&L's *Total* column is gl-node's report for the whole range, not
      the columns added up (every total from one answer)
- [x] With *All dates* or a range open at one end, the report keeps its one
      column, as the old app (the books' first and last days aren't known
      to the screen)
- [x] One gl-node report per column, split into requests of at most seven
      (each report costs 512 of a request's 4096, and a field skipped with
      `@include` still counts); see `docs/api-gaps.md` item 7. Each column
      adds up its own answer; when any column is inexact, no added-up totals
      show in any. The requests are built from generated fragments
      (`IncomeStatementFigures`, `BalanceSheetFigures`), each report under
      its own alias with its dates as variables, and sent together; one
      failing fails the screen
- [x] While a new choice of columns, period or comparison loads, the last
      answer stays, dimmed, under the columns, labels and date line it was
      asked with, never the new ones (the maintainer, 2026-12-02: it had
      shown *Total only*'s $800.00 under *Jan 2026* for a moment)
- [x] `displayColumnsBy` in the URL, left out for *Total only*; the tabs
      carry it between the two statements. Many columns scroll sideways
      inside the card
- [x] Customer (the old default), Employee, Product/Service, Vendor, Days:
      **left out** (inert in the old app: each shows the normal single
      column). *Total only* (one Total column) is the default instead
      (plan question 6, answered). Customer, Vendor and Product/Service come
      back with the store and dimensions

## Compare to

- [x] Previous Year, Previous Period, Year-to-date, Previous year-to-date,
      the old app's ranges: the same days a year earlier; as many days
      ending the day before; January 1 to the range's end; that a year
      earlier. **changed:** a year before February 29 is February 28 (the
      old app moved on to March 1)
- [x] Columns, each its own gl-node answer: P&L *<range>* and *<compare
      label>* (*Previous Year*, *Previous Period*, *Year-to-Date*, *Prior
      Year-to-Date*); Balance Sheet *As of <date>* for each. **changed:** the
      Balance Sheet's headings are long dates (the old app showed
      `2026-03-31`)
- [x] *Change ($)*, *Change (%)*: built in step 13 (below)
- [x] *Select Period* (none, the default); `compareTo` in the URL, left out
      when none; nothing to compare with *All dates* or an open end (as the
      old app)
- [x] Custom period, % of Row, % of Column, % of Expense, % of Income:
      **left out** (inert in the old app)
- [x] Columnar display wins over compare when both are set

## Columns from one request (gl-node 0.9.0)

Decided with the maintainer, 2026-12-07 (`docs/api-gaps.md` items 12 and
7). It replaces, above, the requests of at most seven reports and the
limit of 60 columns.

- [x] The Profit and Loss asks `incomeStatements`, and the Balance Sheet
      `balanceSheets`, once for every column, *Total only* and *Compare to*
      included: one request, and every column from one state of the books
- [x] The Profit and Loss's *Total* is the whole range as one more period,
      never the columns added up
- [x] At most 119 period columns (the old app's 60 before), then *Total*:
      gl-node takes 120 periods. The Balance Sheet, with no *Total*, has
      the same limit
- [x] A range that needs more shows the first 119 under a note (before, the
      columns stopped at 60 without a word while *Total* covered the whole
      range). Profit and Loss: *Showing the first 119 of 157 weeks. Total
      covers the whole range. Choose a shorter period to see every week.*
      The Balance Sheet's leaves out the sentence about Total. The unit is
      the one chosen: weeks, months, quarters, years
- [x] Unchanged: the figures, headings, drill-down, change columns, the
      rounded figures' rule and the addresses
- [x] A node before 0.9.0 gets no message of its own: every node moves to
      0.9.0 before this is deployed
- [x] Custom period and the % calculations stay **left out**
- [x] Proof. bun test: the request, 119 and 120 columns, the note.
      Playwright: fourteen columns in one request, a comparison in one, the
      note. Both pages within 250 KB. *Built 2026-12-07:* also, on the
      10,000-entry company, 119 weeks and *Total* in one request; the note
      is hidden in a drill-down, which shows one column; the loading rows
      show at most five placeholder columns (more ran past the card). 248.6
      KB (Balance Sheet) and 248.4 KB (Profit and Loss)

## Wide reports (P&L and Balance Sheet)

Decided with the maintainer, 2026-12-07: a year by months showed January to
August in an 840px card, and looked as if it ended there (macOS hides the
scrollbar). **changed** from the old app, whose card is always 840px.

- [x] The card is 840px wide, and grows with its columns until it fills
      the window; only past that does the table scroll sideways
- [x] *Account* is at least 200px wide when there are several columns, so
      names break less
- [x] Scrolled sideways, *Account* stays on the left and the Profit and
      Loss's *Total* on the right (the Balance Sheet by periods has none).
      With less than 640px for the table, only *Account* stays
- [x] A soft shadow on each side that has hidden columns, gone at the end,
      in light and dark
- [x] The table can be scrolled with the arrow keys
- [x] Resized columns, collapsing, drill-down and the column limit's note
      work as before; a drill-down's card is 840px
- [x] Printing (columns past the page's edge were cut off without a word):
      up to 5 columns as before; 6 to 13 (12 months and *Total*) landscape,
      the text shrunk to fit; over 13, in place of the table, *54 columns
      are too many to print on a page. Show 13 or fewer, then print again.*
- [x] The Trial Balance and P&L Detail are unchanged
- [x] Proof. Playwright: the card's widths, what stays in place, the
      shadows, the arrow keys, a year by months on one landscape page, the
      message. Screenshots in light and dark. Both pages within 250 KB.
      *Built 2026-12-07:* also resizing on a wide report. 247.6 KB (Balance
      Sheet) and 247.5 KB (Profit and Loss): the drill-down loads when a
      figure is clicked, and the scrolling's measurements with the first
      report of several columns. P&L Detail no longer loads the statements'
      table (246.6 KB, from 249.3). Printing was checked in Chromium only

## Drill-down (P&L and Balance Sheet)

- [x] Clicking an account's own figure opens the section's detail inside
      the card: *Back to Summary* › report › section (and the column, when
      there are several); focus moves to *Back to Summary*; *Expand all* and
      *Collapse all* hide meanwhile; a new filter shows the summary again.
      The figure is a button named by what it shows (`$40.25: entries for
      Supplies`)
- [x] **changed:** the detail covers the column clicked: a P&L column's
      dates, or a Balance Sheet column from the start of the books to its
      date (the old app used the whole range, and the Balance Sheet's From
      date, which left out what came before it)
- [x] One block per account with a figure of its own: name (segments
      joined with ` › `), total, then a table *Date* (`03/31/2026`),
      *Description*, *Ref #*, *Amount* and a *Total* row; *No transactions in
      this period.* when empty. Equity's *Net Income* is a line with its
      figure (it has no entries of its own)
- [x] **changed:** every total is the report's own figure (the account's
      row, the section's total), never the entries added up: the entries
      come in pages from other requests (`docs/plan.md`, *Report totals*).
      The old app added the listed entries up
- [x] **changed:** one line per posting, newest first (the old app's order),
      in the account's display sign: a refund shows negative (the old app
      showed every amount positive, and merged an entry's postings to one
      account)
- [x] Section total at the bottom (*Total <section>*), left out when the
      report isn't exact
- [x] Rows from `journal(account, from, to)`. **changed:** pages of 3,900
      (5,000 until the rows carried their entry's metadata, step 17),
      up to seven accounts to a request: a page that size costs gl-node no
      more than one of 100 (its 512 floor), so a section usually opens in
      one request; an account with a full page is asked again from where it
      ended. Description is the narration, else the payee
- [x] *Ref #*: the entry's number (`ui-ref`, step 17,
      `docs/parity/entry-metadata.md`); *—* for an entry without one, as
      the old app

## Proof

- [x] Trial Balance (2026-11-27). bun test: the account tree, parent rows
      and headings, exact sums per currency, formatting, dates. Playwright
      on the small seeded company (`tests/e2e/app/reports.spec.ts`): rows,
      section and parent totals; the sections add up to gl-node's
      `totalDebit` and `totalCredit`; the date in the URL survives a
      reload; collapsing; a refused key; print hides the controls. Budgets
      on the large one (10,000 entries): content in 445 ms, LCP 296 ms, CLS
      0, one request to gl-node; 229.4 KB first-load JavaScript. The
      `exact: false` screen is unit-tested only: gl-node rounds only with
      amounts at widely different scales, which the seeded books don't have
- [x] Balance Sheet (2026-11-27). bun test: period presets (weeks from
      Monday, quarter and year edges, leap years), the period in the URL
      and back, Net Income out of the accounts, assets + liabilities +
      equity = 0 in stored signs. Playwright on the small company: every
      section, Net Income shown positive (and negative, `-$9.50`, with the
      2099 entry), Total for Liabilities and Equity equal to Total for
      Assets, a preset and an edited date (Custom) in the URL surviving a
      reload, collapsing the group. Budgets on the large one: content in
      262 ms, LCP 196 ms, CLS 0, one request; 233.5 KB first-load
      JavaScript
- [x] Profit and Loss (2026-11-27). bun test: sections nested and added
      up, Total for Income less Total for Expenses equal to gl-node's
      `net`, empty ranges, date-range wording. Playwright on the small
      company, with written-out ranges so the figures don't move with the
      clock: every row of 2026 and its parent totals, Gross Profit, Net
      Income equal to gl-node's `net` (a profit, $10.25; over all dates a
      loss, -$9.50), an empty year at `0.00`, an edited *From* kept through
      a reload and carried by the tab to the Balance Sheet, *Collapse all*.
      Budgets on the large one: content in 323 ms, LCP 224 ms, CLS 0, one
      request; 233.5 KB first-load JavaScript
- [x] Display columns by (2026-11-28). bun test: period columns (clipped
      edges, weeks from the first day, quarters, leap years, the 60 cap, none
      for an open range), the address, requests of at most seven reports with
      dates as variables, answers back in order, statements by column (an
      account missing from a column, each column's own totals and Net
      Income). Playwright on the small company: the P&L by months with
      gl-node's Total, the Balance Sheet by months as of each month's end,
      fourteen columns sent as two requests of seven. 234.7 KB (P&L) and
      235.1 KB (Balance Sheet) first-load JavaScript. Run against a debug
      gl-node build; the budget timings wait for a release build
- [x] Compare to (2026-11-28). bun test: the four ranges (leap days, the
      days before), the filters in the address, each statement's columns
      (compared, by periods, columns winning, nothing to compare with All
      dates). Playwright on the small company: the P&L against the previous
      period (March, then January 29 to February 28) with no change columns,
      kept through a reload; the Balance Sheet against the previous year,
      then *Display columns by* winning. 235.5 KB (P&L) and 235.6 KB
      (Balance Sheet) first-load JavaScript; run against a debug gl-node
- [x] Drill-down (2026-11-28). bun test: the accounts behind a column,
      each account's postings newest first, the pages (seven accounts to a
      request, a full page asked again from its end) against a stand-in
      node. Playwright: a P&L section's entries with the report's totals and
      *Back to Summary*; a Balance Sheet account from the start of the books;
      a column's dates only; on the 10,000-entry company, a section's pages
      at most seven to a request. 239.3 KB (P&L) and 239.5 KB (Balance
      Sheet) first-load JavaScript; run against a debug gl-node
- [x] bun test: period presets (week starting Monday, quarter edges, leap
      years), compare ranges, columnar periods and the cap (120 periods to
      a question, *Total* one of them), the account tree and parent rows,
      decimal sums, URL round trip
- [x] Playwright against a seeded gl-node: each report's totals equal
      gl-node's for the same dates; filters in the URL survive a reload;
      drill-down lists the entries; print hides the controls
- [x] The totals the UI adds up, on a seeded single-currency ledger: Total
      Income − Total Expenses (display signs) equals `net`; assets +
      liabilities + equity (stored signs) is 0; the trial balance's sums
      match `totalDebit` and `totalCredit`; an `exact: false` answer shows
      no added-up totals

## Step 13: reports on gl-node 0.6.0

Checklist written 2026-11-30 with the maintainer's answers (2026-11-30:
the fiscal year on Settings › Company's card; a month and a day; the
wording below approved). gl-node 0.6.0: `trialBalance` rows' `debits` and `credits` and
its `totalDebits` and `totalCredits`, per currency (`docs/api-gaps.md`
item 11); `setFiscalYearStart("MM-DD")` (admin; once set it can be changed
but not removed) and `me { fiscalYearStart }`; with a start set,
`balanceSheet.equity` has `Equity:Retained-Earnings` (the years before the
fiscal year holding the date) and `Equity:Net-Income` (that fiscal year to
the date) (item 10); the ruling that the UI may subtract figures from one
response with the decimal library (item 12).

### Trial Balance per currency

- [x] Each row's *Debit* and *Credit* from `debits` and `credits`, with
      the currency's sign (*$1,590.75*), one line per currency when an
      account holds more than one (the rule above for every report). An
      account's other side is empty (gl-node lists a balance on its own
      side only), as QuickBooks shows; it was *0.00*
- [x] *Total for <section>* per currency, added up from the rows when the
      answer is exact; the bottom *Total* from gl-node's `totalDebits` and
      `totalCredits`
- [x] The **changed** note (amounts without a currency sign) goes

### The fiscal year and Retained Earnings

- [x] Settings › Company's *Company info* card: a row *Fiscal year starts*
      (*January 1*, or *None set* in grey) with *Edit* for admins
      (`setFiscalYearStart` in `allowedFields`); every key sees the row
- [x] *Edit*: the side panel *Fiscal year*, *Fiscal year starts* as a
      *Month* and a *Day* (1 to the month's last day; February to 28, as
      gl-node refuses 02-29), hint *The Balance Sheet splits income into
      Retained Earnings and this year's Net Income from this day. Once set,
      it can be changed but not removed.*; *Cancel* / *Save*; toast *Fiscal
      year saved*; gl-node's refusal in its words
- [x] Balance Sheet, with a start set: Equity shows *Retained Earnings*
      and then *Net Income* (gl-node's figures, each column for its own
      date's fiscal year), after Equity's accounts, as QuickBooks does;
      drilled into, each is a line with its figure (no entries of its own)
- [x] Without a start: the one *Net Income* row of every year, as now

### Compare to's change columns

- [x] Profit and Loss and Balance Sheet, compared: the two columns, then
      *Change ($)* and *Change (%)*, as the old app, on every row and total
- [x] *Change ($)*: the range's figure less the compared one, per
      currency (a currency in one column only counts 0 in the other), with
      the decimal library, never JavaScript numbers
- [x] *Change (%)*: the change over the compared figure's size, to one
      decimal (*12.5%*); against a zero base *0.0%* when both are zero,
      else *100.0%*. **changed:** *-100.0%* when the figure fell from
      nothing (a loss where there was none); the old app said *100.0%*
      either way
- [x] When either column's answer is rounded (`exact: false`), the change
      columns stay empty, as totals do, under the note that figures were
      rounded once
- [x] Both answers come in one response (aliased fields), never two
      requests

### Proof

- [x] bun test: the trial balance per currency, Retained Earnings out of
      Equity's accounts and into its total, the change figures (decimal,
      one decimal place, a zero base, a currency in one column only, a
      rounded answer), the percent format, the fiscal year's day and month
- [x] Playwright on a company of its own with entries in 2025 and 2026 and
      a euro account: the trial balance per currency with totals; the
      Balance Sheet's one Net Income, then the fiscal year set on Settings ›
      Company (February offers 28 days) and Retained Earnings before Net
      Income, a read key with no *Edit*; the Profit and Loss and Balance
      Sheet compared, with the change columns from one request, and no
      drill-down on them. The seeded reports' expectations: currency signs
      and the change columns. Budgets: 246.7 KB (Balance Sheet) and 246.5
      KB (Profit and Loss) first-load JavaScript, 0.5 KB more than before
      this step
