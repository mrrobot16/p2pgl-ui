# Parity: transactions

Status: checklist written 2026-11-29, with the maintainer's answers
(2026-11-29); 6a built 2026-11-29. 6a is the list and one transaction's detail, read-only; 6b
is the Journal Entry form, writing. The list loads a date range and shows
it newest first; it lives at `/app/transactions`, under Accounting.

Old app: no list of every transaction. Its lists were per account (the
register, `src/components/bank-register/`) or per type (*Expense
transactions*, *Sales transactions*), and its entry forms
(`src/components/accounting/*-form-page.tsx`) opened from the register's
header (*+ Deposit*, *+ Check*, *+ Journal*, *+ Expense*). QuickBooks:
`expenses-list.png` (the list's layout: a dates chip, a filter, the table,
*First · Previous · 1 - N of M · Next · Last*, *New transaction*) and
`shell-advanced-transactions-search.png` (its columns).

gl-node: `journal(account, from, to, limit, offset)` (oldest first, no
count), `transaction(txid)`, `appendTransaction(input)` (6b). A
transaction has a date, a flag (`*` complete, `!` needs review), payee,
narration, tags, links, postings, `enteredBy` and its `txid`; no type,
status, number or contact (CLAUDE.md).

Marks: `[ ]` to build, `[x]` built and checked, **waiting:** a gl-node API,
**left out:** not backed or an old placeholder, **changed:** must differ,
**6b:** the writing step.

## Route and frame (6a)

- [x] `/app/transactions`, page title *Transactions*, in the All apps sub
      menu under Accounting, after Chart of Accounts
- [x] Page header: breadcrumb *Accounting / Transactions*, title
      *Transactions*
- [ ] *New transaction* (QuickBooks' green split button): **6b**, with
      *Journal entry* its one choice

## Filters (6a)

- [x] *Dates*: the reports' period presets (This year to date, All dates,
      … Custom, From and To) plus *Last 12 months*, the default (QuickBooks'
      *Dates: Last 12 months*); in the address (`reportPeriod`, `from`,
      `to`), the default left out
- [x] The range loads whole, from `journal(from, to)` in pages of 10,000
      (gl-node's most; a page costs about 2,000 of a request's 4,096, so one
      to a request, and most ranges are one request), then shows newest first (gl-node lists oldest first with no
      count: `docs/api-gaps.md` item 13). A range open at an end asks from
      `0001-01-01` or to `9999-12-31`
- [x] *Filter by payee, description or account* (text, any case) over the
      loaded range, in the page only
- [x] QuickBooks' *All transactions* type select: **left out** (no types);
      its *Filter* panel (type, status, payee, category): **later**, an
      account filter first (`journal(account:)`)

## Table (6a)

- [x] Columns: *Date* (`03/31/2026`), *Payee*, *Description* (the
      narration; a *Needs review* badge when the flag is `!`), *Accounts*
      (each posting's account, ` › ` between parts, one per line; *+N more*
      past three), *Amount* (the entry's debits added up, per currency: one
      entry's postings from one answer)
- [x] QuickBooks' *Type*, *No.*, *Contact* links, *Due date*, *Balance*,
      *Sales tax*: **left out** (gl-node has no types, contacts, bills or
      taxes); *No.* **waiting:** entry metadata (011 unit 4)
- [x] QuickBooks' bottom *Total* row: **left out**: the entries come in
      pages from several requests, and totals across pages are gl-node's to
      give (CLAUDE.md)
- [x] Newest first; entries of one day in gl-node's order, reversed
- [x] 100 rows a page: *First · Previous · 1 - 100 of N · Next · Last*,
      greyed at the ends
- [x] Selection checkboxes and the *Action* column (*View/Edit*):
      **left out**; a row opens the entry (below); editing never comes (the
      ledger is append-only)
- [x] Loading: skeleton rows; error: the connection message with *Try
      again*; nothing in range: *No transactions in this period.*

## One transaction (6a)

- [x] Clicking a row (or Enter on it) opens the entry in a dialog: date,
      payee, description, *Needs review* when flagged, tags, links, the
      postings (*Account*, *Debit*, *Credit*, one line per currency and
      posting), *Entered by* (the user id; *—* when none: the operator key, typed
      into the `.bean`, or written before people had keys),
      and the `txid`
- [x] The entry's address: `?txid=…` added to the list's, so it can be
      shared and reloaded; from the address, an entry not in the loaded
      range comes from `transaction(txid)`; an unknown `txid` says *This
      transaction isn't in these books* (one not of 64 hex characters
      without asking gl-node, which would refuse it)
- [x] Cost and price on a posting: shown after its amount (`{…}`, `@ …`)
- [ ] *Reverse* (a new, reversing entry): **6b** or later, with the
      maintainer

## Journal Entry form (6b)

- [ ] Written when 6b starts, from the old `journal-form-page.tsx`

## Proof

- [x] bun test: the extra preset, the range's pages (a full page asks
      again), newest first, the amount per currency, the text filter, the
      pager
- [x] Playwright against the seeded companies: the list newest first with
      every column; a date range in the address; the text filter; the pager
      on the large company; an entry's dialog from a click and from its
      address; one request for the default range on 10,000 entries (load
      1,029 ms, LCP 192 ms, CLS 0, on a debug gl-node build; all dates, two
      requests); 237.3 KB first-load JavaScript
