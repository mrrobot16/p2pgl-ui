# Parity: QuickBooks' sections in the reports

Status: checklist decided with the maintainer and built, 2026-12-08.

The Balance Sheet, the Profit and Loss and P&L Detail, grouped by account
type (`ui-type`, `docs/parity/chart-of-accounts.md`, step 14). It replaces
the items waiting for account categories in `docs/parity/reports.md`.

Old app: `src/components/reports/reports-page.tsx` (Bank Accounts, other
current assets and Fixed Assets; one list of liabilities). QuickBooks sets
the groups and their names.

Marks: `[ ]` to build, `[x]` built and checked.

## An account's group

- [x] The types come in the report's own request (`accounts`), so a report
      still asks once. P&L Detail's first request holds fewer lines for
      it (7,300 a root, from 8,500); the rest follow, as they do today
- [x] An account goes by its own type. With none, by its nearest parent's
- [x] A type that doesn't fit the account's root (Credit Card on an asset)
      counts as none
- [x] An account and its subaccounts of different types each go in their
      own group, with the parent's name as a heading in both, and a total
      for each
- [x] A name shown in two groups opens and closes in each one separately,
      on the Statement of Cash Flows too
- [x] A changed type moves the account in past periods too: the type has
      no date

## Balance Sheet

- [x] *Assets*:
  - *Current Assets*: *Bank Accounts*, *Accounts Receivable*, *Other
    Current Assets*
  - *Fixed Assets*
  - *Other Assets*
- [x] *Liabilities*, in *Liabilities and Equity*:
  - *Current Liabilities*: *Accounts Payable*, *Credit Cards*, *Other
    Current Liabilities*
  - *Long Term Liabilities*
- [x] Every group has its *Total for …* and collapses, its total then on
      its heading
- [x] A group with no figures in any column isn't shown. *Assets*,
      *Liabilities* and *Equity* always are
- [x] An account with no type is listed directly under *Assets* or
      *Liabilities*, after the groups, and isn't in the current totals.
      Books with no types look as they did
- [x] Equity, *Retained Earnings*, *Net Income* and the grand totals are
      unchanged
- [x] A figure opens the entries of its group; an account with no type,
      those of all of *Assets* or *Liabilities*

## Profit and Loss

- [x] *Income*, *Cost of Goods Sold*, *Gross Profit*, *Expenses*, *Net
      Operating Income*, *Other Income*, *Other Expenses*, *Net Other
      Income*, *Net Income*
- [x] *Cost of Goods Sold*, *Other Income* and *Other Expenses* show only
      with a figure in some column, and *Net Other Income* with either of
      the last two. *Income* and *Expenses* always show
- [x] An account with no type stays in *Income* or *Expenses*
- [x] *Gross Profit* is Income less Cost of Goods Sold; *Net Operating
      Income* is Gross Profit less Expenses; *Net Other Income* is Other
      Income less Other Expenses. The screen adds these up, per currency,
      from one answer
- [x] *Net Income* is always gl-node's `net`, and so is *Net Operating
      Income* when there's no other income or expense
- [x] A rounded answer leaves out every total the screen adds up, as today

## P&L Detail

- [x] The same sections, in the same order, by the same rules, with a new
      *Gross Profit* row
- [x] A section shows when it has lines or a figure
- [x] The *Account* filter: a parent still shows everything under it,
      whatever the types

## Unchanged

- [x] The Trial Balance, and the Statement of Cash Flows but for its
      collapsing

## Proof

- [x] bun test: an account's group (its own type, a parent's, one that
      doesn't fit, none), mixed types, each total per currency and per
      column, hidden groups, a rounded answer
- [x] Playwright on a real 0.9.0 node, on a company with every type: each
      figure as worked by hand, one request, columns, a comparison, the
      drill-down, collapsing a name in one group only, and the Profit and
      Loss's totals equal to P&L Detail's
- [x] Books with no types read as before
- [x] Screenshots in light and dark; every page within 250 KB
