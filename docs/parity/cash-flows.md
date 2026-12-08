# Parity: Statement of Cash Flows

Status: checklist decided with the maintainer, 2026-12-08, and
built the same day.

Old app: none. QuickBooks' *Statement of Cash Flows* sets the layout and
the words; the look is our Profit and Loss (`docs/parity/reports.md`).

gl-node 0.9.0: `cashFlowStatements(periods)`, by the indirect method, and
an account's `ui-cash-flow` key, set with `openAccount` or `updateAccount`
(`docs/api-gaps.md` item 22).

Marks: `[ ]` to build, `[x]` built and checked, **left out:** not shown.

## The report (`/app/reports/cash-flows`)

- [x] *Statement of Cash Flows* after *Balance Sheet*, in the Standard
      Reports list and in the report tabs
- [x] The layout, QuickBooks':
  - *Operating Activities*: *Net Income*; *Adjustments to reconcile Net
    Income to net cash provided by operations*, a collapsible heading over
    the operating accounts, with its *Total for …*; then *Net cash provided
    by operating activities*
  - *Investing Activities*: its accounts, then *Net cash provided by
    investing activities*
  - *Financing Activities*: its accounts, then *Net cash provided by
    financing activities*
  - *Net cash increase for period*, *Cash at beginning of period*, *Cash
    at end of period*
- [x] The labels stay the same when a figure is negative
- [x] Each cash account's own change: **left out**, as QuickBooks
- [x] The filters of the Profit and Loss: *Report period*, *From*, *To*,
      *Display columns by*, and *Compare to* with its change columns. The
      tabs carry them between the reports that take a period
- [x] One request for every column: at most 119 periods, then *Total*, the
      whole range as one more period
- [x] Net Income, the three sections' totals, the net increase and the
      cash at the beginning and end are gl-node's own figures. The
      adjustments' total and a parent account's are added up from the rows
      of one answer
- [x] The cash at the beginning and end shows in every column, each for
      its own period, and in the change columns
- [x] The sections stay on screen when empty
- [x] Rounded figures, wide tables, printing and several currencies: as
      the Profit and Loss
- [x] When a column's three sections don't add up to its change in cash,
      in any currency, a note; the figures stay gl-node's: *The three
      sections don't add up to the change in cash. This happens with
      currency conversions, or with holdings booked at a cost or price.*
- [x] *From* after *To*: *From is after To. Choose an earlier From date.*
      in the card, and no request (gl-node refuses such a period)

## Drill-down

- [x] An account's figure opens its entries, as in the Profit and Loss,
      for the column's dates and in the report's sign: a rise in
      receivables shows negative, so the entries match the total
- [x] *Net Income* opens the Profit and Loss for that column's dates
- [x] The totals, the cash at the beginning and end, and the change
      columns aren't links

## An account's section

- [x] *Cash flow section* in the *New account* and *Edit account* panels,
      for balance sheet accounts only: *Automatic*, *Cash*, *Operating*,
      *Investing*, *Financing*. Hint: *Where this account shows on the
      Statement of Cash Flows.*
- [x] *Automatic* names the section the account type gives, and changes
      with the type: *Automatic (Investing)* for a Fixed Asset. With no
      type it's just *Automatic*: the section can then depend on the bank
      connected to the account
- [x] Kept in the account's `ui-cash-flow` (`cash`, `operating`,
      `investing`, `financing`). *Automatic* keeps none, and choosing it
      again clears the key
- [x] A new subaccount starts with its parent's choice, as its type does.
      The choice is for that account only, not the subaccounts it already
      has
- [x] A change moves the account in past periods too: the key has no date

## Proof

- [x] bun test: the layout from gl-node's answer, the note's check per
      currency, the Automatic names for every balance sheet type, the key
      kept and cleared
- [x] Playwright on a real 0.9.0 node, with a company of its own: every
      figure as worked by hand, months in one request, a comparison, the
      drill-down and Net Income's link, the note, *From* after *To*, and an
      account moved to another section and back
- [x] Screenshots in light and dark; every page within 250 KB. *Built
      2026-12-08:* 247.3 KB
