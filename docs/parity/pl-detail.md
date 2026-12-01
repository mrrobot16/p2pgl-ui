# Parity: P&L Detail (step 16)

Status: checklist written 2026-12-01; decisions by the maintainer
(2026-12-01): QuickBooks' columns (no *Transaction type*), every line of
the period on one report, a line opens its entry, reached from Standard
Reports and the tabs, the chart's *Run report* and an *Account* filter.
The wording below approved by the maintainer (2026-12-01); the
questions at the end sent to the gl-node session the same day. **Not
built until gl-node ships the query
below** (the gl-node session, 2026-12-01: after `docs/api-gaps.md` item
18).

Old app: `src/components/reports/pl-detail-page.tsx` (its frame, filters,
*Account* select, account blocks, *Total for*, *Net Operating Income* and
*Net Income*), `src/constants/reports.ts` (the *P&L Detail* row and tab,
`FileSearch`), `chart-of-accounts-page.tsx` (*Run report* for income and
expense accounts, `/reports/pl-detail?account=`). QuickBooks: its *Profit
and Loss Detail* columns (Date, Transaction type, Num, Name, Memo, Split,
Amount, Balance; there's no screenshot of it in
`docs/qbo-reference.md`), and *Run report* in the chart's Action column
(`chart-of-accounts.png`).

gl-node, planned (`docs/api-gaps.md` item 19): `register(account:
"Income", subaccounts: true)` and `registerPage` alike: every line on the
account and the accounts under it, each row with its account and a
running balance within that account, sorted by account then in the
shared order, with `total`. Two aliased calls, Income and Expenses, beside
`incomeStatement(from, to)`, make the report in one request.

Marks: `[ ]` to build, `[x]` built and checked, **waiting:** a gl-node API,
**left out:** not backed, **later:** a later step.

## Route and frame

- [ ] `/reports/pl-detail` (the old app's address), in the shared report
      frame: *‹ Standard Reports*, the tab row, the title *P&L Detail*, the
      filter row, the report card with *Expand all* / *Collapse all* and
      *Print*
- [ ] Standard Reports: a *P&L Detail* row (`FileSearch`) after Trial
      Balance, and a *P&L Detail* tab; the tabs keep the period
- [ ] Card heading: *P&L Detail*, the company's label, the date line; with
      an account, *P&L Detail — Expenses › Office*

## Filters

- [ ] *Report period*, *From*, *To*: the Profit and Loss's choices and
      default, in the address
- [ ] *Account*: *All accounts*, then the income and expense accounts the
      Profit and Loss shows (by name, ` › ` between parts); one account
      shows it and the accounts under it; in the address (`?account=`)
- [ ] An address naming an account that isn't an income or expense account
      the report shows: *All accounts*, as the old app ignored one it
      didn't know

## The report

- [ ] Sections as the Profit and Loss: *Income*, *Expenses*; accounts
      nested by their `:` parts as there, each collapsible
- [ ] Each account with lines: its heading, then a table of its lines,
      oldest first (QuickBooks), then *Total for <account>* with the
      report's own figure for it (`incomeStatement`), never the lines added
      up
- [ ] Columns, QuickBooks': *Date* (`MM/DD/YYYY`, a link that opens the
      entry), *No.* (the entry's `ui-ref`), *Payee*, *Memo* (the
      narration), *Split* (the entry's other account, or *-Split-* when it
      has several), *Amount*, *Balance* (the running total within the
      account). Income and expenses shown positive, as on the Profit and
      Loss; a refund shows negative. *Transaction type*: **left out**
      (entries have none)
- [ ] *Needs review* beside the date of an entry flagged `!`, as on the
      Transactions list and the register; *(rounded)* beside a balance
      gl-node rounded once
- [ ] Parents and sections: *Total for <parent>*, *Total for Income*,
      *Total for Expenses*, as the Profit and Loss adds them (sums of one
      answer's rows, per currency, left out when the answer isn't exact);
      then *Net Operating Income* and *Net Income*, gl-node's own. With an
      account chosen, its blocks and their totals only (the old app left
      out Net Income then)
- [ ] Every line of the period on one report: one request for most periods;
      past what one request may carry, the next lines are asked for until
      `total` is reached, as the Transactions list does. A message under
      the card while it's still loading more: *Loading more lines…*
- [ ] Empty: *No income or expense activity in this period.* (the old
      app's); loading: skeleton rows; failure: the connection message with
      *Try again*
- [ ] A line opens its entry in the Transactions screen's dialog (read
      only), kept in the address (`&txid=`)

## Getting there

- [ ] Chart of accounts: *Run report* in the *Action* column for income and
      expense accounts, where balance sheet accounts have *View register*
      (QuickBooks), for every key; it opens
      `/reports/pl-detail?account=<name>` for the Profit and Loss's
      default period
- [ ] The chart's title-row *Run report* (a toast in the old app): **left
      out**

## For the gl-node session: the planned query

Asked before it's built, as the plan says (the node writes the exact
GraphQL addition for us to comment on):

- [ ] **Order:** lines oldest first within each account (QuickBooks' P&L
      Detail, its balance growing down the page); `register` lists newest
      first by default, so `oldestFirst: true` with `subaccounts: true`
- [ ] **Balance from the period's start:** a P&L Detail's *Balance* starts
      at zero on `from`; `register`'s `balance` counts from the account's
      first entry whatever the dates. Wanted: the running balance within
      the period (an argument or a second field), so the UI never
      subtracts one figure from another
- [ ] **Each row's fields:** its `account`, and the register's
      `otherAccounts`, `entryMetadata`, `flag` and `exact`
- [ ] **Size:** how many rows one call may return, and its weight with
      these fields, so a year on the 10,000-entry test company (Income and
      Expenses, beside `incomeStatement`) fits one request; and `total`
      on `registerPage` for the rest

## Proof

- [ ] bun test: the blocks from the rows (accounts, parents, sections), the
      columns and signs, *-Split-*, the totals from one answer, paging until
      `total`
- [ ] Playwright against the gl-node build that ships the query: Standard
      Reports and the tab; a year's report with its columns, running
      balances, *Total for* lines, Net Income; the *Account* filter and an
      unknown account; *Run report* from the chart; a line opening its
      entry; the 10,000-entry company (`@large-books`). Budget: one
      request; first-load JavaScript within 250 KB
