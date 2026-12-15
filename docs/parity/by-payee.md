# Parity: By Payee

Status: checklist decided with the maintainer, 2026-12-15, and built the
same day.

Old app: `components/reports/by-payee-page.tsx`, *Income & Expenses by
Payee*: a row per payee under *Income* and under *Expenses*, the largest
first, with *Total for Income*, *Total for Expenses* and *Net Income*.

gl-node 0.10.0: `groupedIncomeStatement(from, to, groupBy: { payee: true
})`: each payee's income and expenses by account, the entries without a
payee last, and the period's own income statement, from one read of the
books.

Marks: `[ ]` to build, `[x]` built and checked, **left out:** not shown,
**changed:** must differ.

## The report (`/app/reports/by-payee`)

- [x] *By Payee* (`Users`) after *P&L Detail*, in the Standard Reports
      list and in the report tabs, as the old app
- [x] Title *By Payee*; the card's heading *Income & Expenses by Payee*;
      columns *Payee* and *Total*
- [x] Filters: *Report period*, *From*, *To*. The tabs carry them between
      the reports that take a period, and the tab remembers them
- [x] *Income* and *Expenses*, each a collapsible section with a row per
      payee and its *Total for …*, then *Net Income*
- [x] **new** (the maintainer, 2026-12-15): a payee's row opens to its
      accounts. Payees start closed. The payee's total stays on its own
      row, open or closed. *Expand all* opens every payee; *Collapse all*
      closes the sections too, as on the other reports
- [x] The largest first, payees and the accounts under them (the old
      app's order). With several currencies: by the one most of the
      section's payees have, then the next
- [x] Payees as written (the maintainer, 2026-12-15): *Amazon* and
      *AMAZON* are two rows
- [x] **changed** (the maintainer, 2026-12-15): transactions without a
      payee are one row, *No payee*, last in each section. The old app
      used the memo, or else the account's name
- [x] Cost of Goods Sold and the other expense accounts are in
      *Expenses*, and other income is in *Income*, so *Net Income* is the
      Profit and Loss's
- [x] *Net Income* is gl-node's `net`. A payee's total and a section's are
      added up from the rows of one answer, and only where gl-node says
      they're exact; otherwise they're left out, with a note
- [x] Nothing in the period: *No income or expense activity in this
      period.* In one section only: *No income this period.* / *No
      expenses this period.*
- [x] *From* after *To*: *From is after To. Choose an earlier From date.*
      in the card, and no request (gl-node refuses such a period)
- [x] More than gl-node's 1,000 payees (`TOO_MANY_GROUPS`): *This period
      has too many payees to show. Choose a shorter period.*
- [x] *Display columns by* and *Compare to*: **left out** (not in the old
      app; gl-node groups one period at a time)

## Drill-down

- [x] **new** (the maintainer, 2026-12-15): a payee's amount opens its
      transactions in that section for the period, by account, in the
      Profit and Loss's drill-down; an account's amount under a payee opens
      that account's only
- [x] gl-node can't list one payee's entries, so the drill-down reads the
      entries of the accounts behind the figure and keeps the payee's
      (`docs/api-gaps.md` item 27)
- [x] The sections' totals and *Net Income* aren't links

## Proof

- [x] bun test: the sections, the order (several currencies too), *No
      payee*, totals left out when rounded, the payee's entries
- [x] Playwright on a real 0.10.0 node, with a company of its own: every
      figure as worked by hand, opening and closing, both drill-downs, *No
      payee*, *From* after *To*, an empty period, the tabs
- [x] One request on opening, within the speed budgets on the
      10,000-entry company; every page within 250 KB
- [x] Screenshots in light and dark

`src/lib/reports/by-payee.test.ts` and `drill-down.test.ts`;
`tests/e2e/app/by-payee.spec.ts`, with a seeded company of 1,001 payees
(`seeded-payees`) that gl-node refuses for the year and answers for a
month. The report: 243.3 KB; the drill-down loads with the first figure
clicked.
