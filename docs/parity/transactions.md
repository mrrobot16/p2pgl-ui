# Parity: transactions

Status: checklist written 2026-11-29, with the maintainer's answers
(2026-11-29); 6a and 6b built 2026-11-29. 6a is the list and one transaction's detail, read-only; 6b
is the Journal Entry form, writing. The list loads a date range and shows
it newest first; it lives at `/app/transactions`, under Accounting. On
gl-node 0.7.0 (`docs/api-gaps.md` item 13; decisions and wording, no new
words, approved by the maintainer, 2026-12-02): the list pages from gl-node, newest first with its total,
and the register gets its total too (`docs/parity/register.md`).

Old app: no list of every transaction. Its lists were per account (the
register, `src/components/bank-register/`) or per type (*Expense
transactions*, *Sales transactions*), and its entry forms
(`src/components/accounting/*-form-page.tsx`) opened from the register's
header (*+ Deposit*, *+ Check*, *+ Journal*, *+ Expense*). QuickBooks:
`expenses-list.png` (the list's layout: a dates chip, a filter, the table,
*First · Previous · 1 - N of M · Next · Last*, *New transaction*) and
`shell-advanced-transactions-search.png` (its columns).

gl-node: `journal(account, from, to, limit, offset)` (oldest first, no
count), `transaction(txid)`, `appendTransaction(input)` (6b). gl-node
0.7.0: `journalPage(from, to, newestFirst: true, limit, offset)`
answering `{ entries total }` from one read, in the order every node
shares (date, then lamport, then txid). A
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
- [x] *New transaction* ▾ (QuickBooks' green button): **6b**, with
      *Journal entry* its one choice

## Filters (6a)

- [x] *Dates*: the reports' period presets (This year to date, All dates,
      … Custom, From and To) plus *Last 12 months*, the default (QuickBooks'
      *Dates: Last 12 months*); in the address (`reportPeriod`, `from`,
      `to`), the default left out. Kept on 0.7.0 (the maintainer,
      2026-12-02), though every range now costs the same
- [x] The range loads whole, from `journal(from, to)` in pages of 10,000
      (gl-node's most; a page costs about 2,000 of a request's 4,096, so one
      to a request, and most ranges are one request), then shows newest first (gl-node lists oldest first with no
      count: `docs/api-gaps.md` item 13). A range open at an end asks from
      `0001-01-01` or to `9999-12-31`
- [x] **gl-node 0.7.0:** pages from gl-node instead (the maintainer,
      2026-12-02): `journalPage(from, to, newestFirst: true, limit: 100,
      offset)`, a page a request with its `total`, so the first rows show at
      once whatever the range, *All dates* included. The screen's one
      request is the first page; *Next*, *Last* and the others each ask for
      theirs
- [x] The filter, typed into: the whole range loads once (pages of 10,000,
      as before), skeleton rows meanwhile (the maintainer, 2026-12-02);
      then the matches, newest first, 100 a page; further typing filters at
      once; cleared, the list is gl-node's pages again
- [x] *Filter by number, payee, description or account* (text, any case)
      over the loaded range, in the page only (the number since step 17)
- [x] QuickBooks' *All transactions* type select: **left out** (no types);
      its *Filter* panel (type, status, payee, category): **later**, an
      account filter first (`journal(account:)`)
- [x] **new** (the maintainer, 2026-12-07): *Dates*, the search and the
      page come back as they were left, from the address and the tab's
      memory: see `docs/parity/app-shell.md`, *coming back to a page as it
      was left*

## Table (6a)

- [x] Columns: *Date* (`03/31/2026`), *No.* (the entry's `ui-ref`, step
      17, `docs/parity/entry-metadata.md`), *Payee*, *Description* (the
      narration; a *Needs review* badge when the flag is `!`), *Accounts*
      (each posting's account, ` › ` between parts, one per line; *+N more*
      past three), *Amount* (the entry's debits added up, per currency: one
      entry's postings from one answer)
- [x] QuickBooks' *Type*, *Contact* links, *Due date*, *Balance*,
      *Sales tax*: **left out** (gl-node has no types, contacts, bills or
      taxes); *No.* built in step 17
- [x] QuickBooks' bottom *Total* row: **left out**: the entries come in
      pages from several requests, and totals across pages are gl-node's to
      give (CLAUDE.md)
- [x] Newest first; entries of one day in gl-node's order, reversed
- [x] **gl-node 0.7.0:** gl-node's own newest-first order (the order every
      node shares), no longer turned round in the browser
- [x] 100 rows a page: *First · Previous · 1 - 100 of N · Next · Last*,
      greyed at the ends
- [x] **gl-node 0.7.0:** *N* is gl-node's `total` (with the filter, the
      matches); *Last* asks for the last page straight away. While a page
      loads, the page shown stays, dimmed and marked busy (as the reports;
      the maintainer, 2026-12-02)
- [x] Selection checkboxes and the *Action* column (*View/Edit*):
      **left out**; a row opens the entry (below). Editing, and checkboxes to
      delete several: `docs/parity/editing.md`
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
      range (on 0.7.0: not on the page shown) comes from `transaction(txid)`; an unknown `txid` says *This
      transaction isn't in these books* (one not of 64 hex characters
      without asking gl-node, which would refuse it)
- [x] Cost and price on a posting: shown after its amount (`{…}`, `@ …`)
- [x] *Reverse* at the foot of the entry's window (its *Close* is the ×
      at the top), for a journal entry
      (`ui-type` `journal`) and a key that can enter transactions
      (`appendTransaction`). Not for other types or entries without one: a
      wrong check or expense waits for *Delete* and *Edit*
      (`docs/parity/editing.md`). Decided 2026-12-09, as QuickBooks
- [x] It opens the Journal Entry form at `/app/journal?reverse=<txid>`,
      filled in, not saved: dated the first of the month after the
      entry's, number `<no.>-R` (blank without one), the entry's currency,
      memo *Reversal of "…" of 2026-12-31* (as *Save and Reverse*), each
      line's debit and credit swapped. Title *Journal Entry #7-R*. Saving
      is the form's own (toast *Journal entry saved*); *Close form* goes
      back to the entry
- [x] Not offered for an entry in several currencies or with a cost or
      price: waits for the form of `docs/parity/editing.md` part 2. One
      with a payee or line descriptions opens with a note above the lines:
      *The payee and the lines' descriptions aren't carried over.*
- [x] From the address alone (a reload, a link): the entry comes from
      `transaction(txid)`; an unknown one says *This transaction isn't in
      these books*; one that isn't a journal entry or doesn't fit, *This
      transaction can't be reversed here.* A saved reversal leaves the
      address, so a reload starts a new entry
- [ ] **new** 2026-12-09: a reversal dated before the entry it reverses
      gets a note under its date, in the warning colour, as soon as the
      date is chosen: *Dated before the entry it reverses (12/09/2026).*
      Saving still works, with no extra click. Where: *Save and Reverse*'s
      *Reversal date* (against the *Journal date*), and the *Journal date*
      of the form *Reverse* filled in (against the reversed entry's date)
      until the form is cleared or saved. The same day as the entry: no
      note
- [x] Reverse stays when 0.10.0 brings *Delete*: it adds a visible
      opposite on a later date (accruals); *Delete* hides an entry and its
      same-date opposite

## Journal Entry form (6b)

Old app: `journal-form-page.tsx` in the full-screen shell
(`full-screen-form-shell.tsx`), at `/journal`. Written 2026-11-29.

- [x] Opened from the Transactions list's *New transaction* ▾ → *Journal
      entry* (QuickBooks' menu; the old app opened it from the register,
      which waits for `register`), at `/app/journal` (QuickBooks' address; the
      old app's `/journal` sat outside its `/all-apps`), full screen over the
      app
- [x] The full-screen frame: title *Journal Entry*, *Scroll to bottom*, the
      toolbar links, *Close form* (back where it came from, else the
      Transactions list); a scrolling body and a pinned footer. *Pin*
      (disabled), *Feedback*, *Choose what you use* and *Help* (toasts in
      the old app): **left out**
- [x] **fixed** (the maintainer, 2026-12-06, wording approved): *Close
      form*, *Cancel* and *Save and close* go back only to a page of the
      app. When the form was the first page the tab opened (a bookmark, a
      typed address, a link from elsewhere, a reload of the form), they go
      to the Transactions list, never back out of the app or to a blank
      page. A tab opened by *Copy* still closes itself. Built 2026-12-06:
      the address the document first loaded at (the browser's navigation
      entry) tells a tab that opened on the form; bun test
      (`first-page.test.ts`); Playwright, opened directly, from the list
      with a filter, and reloaded
- [x] *Journal date* (today by default)
- [x] *Journal no.* and the title's *#7*: built in step 17
      (`docs/parity/entry-metadata.md`)
- [x] **changed:** *Currency*, for the whole entry (QuickBooks shows one in
      a company with several): the currencies the open accounts take, the
      most used first chosen; any other may be typed. The old app was USD
      only
- [x] Lines table: *#*, *Account* (the open accounts, by name), *Debits*,
      *Credits*, a copy and a delete button per line; eight lines to start;
      typing a debit clears the line's credit and the other way round;
      *Total* row of each column, per the form's figures (exact decimals)
- [x] **new** (the maintainer, 2026-12-05, wording approved): *+ Add new*
      in a line's *Account*, as the rule in `docs/parity/app-shell.md`
      says. *New account* opens with no type chosen; once saved, it's that
      line's account. Built 2026-12-05: the panel loaded on demand, over
      the form; Playwright, *+ Add new "Coffee"* as Expenses on line 1 and
      the entry written with it
- [x] The line's *Description* and *Name* columns: **waiting:** posting
      metadata (011 unit 4) and the store (customers, vendors); the drag
      handle (it never dragged): **left out**
- [x] *Add lines* (two more), *Clear all lines*, *Clear 0 Value Lines*.
      **changed:** *Clear 0 Value Lines* keeps only lines with a debit or
      credit other than zero, whatever their account; the old app kept a
      line with an account and no amount (the maintainer, 2026-11-29)
- [x] *Memo*, written as the entry's narration. The links copying names,
      tags and descriptions to the memo: **left out** with those columns
- [x] Toolbar: *Export CSV* (Account, Debits, Credits), *Paste Excel* (the
      same columns, tab or comma separated; accounts matched by name, any
      case), *Copy* (a new tab with these lines)
- [x] Footer: *Cancel*, *Clear*; *Print*; *Save and new* (the form empties
      for the next) with ▾ *Save and close*, whose menu opens above the
      button, as the old app's (**fixed** 2026-12-09: it opened below the
      pinned footer, off the screen). The old *Save* did what *Save
      and new* does: **left out**. *Make recurring*: **left out** (needs
      storage); attachments: **left out** (needs storage)
- [x] **new** 2026-12-09: on Save, when exactly one line has an account
      and no amount and the debits and credits differ, that line gets the
      difference on the short side (credits short: a credit; debits short:
      a debit), and nothing is saved. Under the form: *Line 2's credit was
      filled in with $500.00 to balance the entry. Check it and save
      again.* With two or more such lines, or totals already equal: *Every
      line needs a debit or a credit amount.*, as before. The same for
      *Save and Reverse* (its date dialog comes after)
- [x] *Save and Reverse*: a dialog asks the reversal date (the first of the
      next month by default), then saves the entry and a second one on that
      date with every debit and credit swapped, narration *Reversal of …*.
      They are two writes: if the second fails, the message says the first
      was saved
- [x] Checks before saving (the old app's words): *Enter the journal
      date.*, *A journal entry needs at least two lines.*, *Every line with
      an amount needs an account.*, *A line can have a debit or a credit,
      not both.*, *Every line needs a debit or a credit amount.*, *Debits
      and credits must be equal (difference $…).* New: an amount that isn't
      a number, no currency, an account that doesn't take the currency
- [x] Saving: `appendTransaction` with the date, the memo as narration, a
      posting per line (debits positive, credits negative, each amount as
      typed, without `$` and commas); toast *Journal entry saved*; an error
      under the memo is scrolled into view. **changed:** each entry carries
      its own `ui-id` since step 17, so the same entry saved twice is two
      entries, as in QuickBooks; only a retry after a lost answer comes
      back `alreadyExisted` (`docs/parity/entry-metadata.md`). Until step
      17 gl-node kept one copy, and the form said *This journal entry is
      already in the books*; gl-node's own refusals
      (a key that can't write) show under the form in its words
- [x] **fixed** 2026-12-09: an account that opens after the journal date
      asks the register's question before saving, one for them all: *Open
      Personal-Loan2 earlier?* / *Personal-Loan2 opens on 12/05/2026,
      after this transaction (11/30/2026).* [*Cancel*] [*Open from
      11/30/2026*]; several: *Open these accounts earlier?*. *Cancel* saves
      nothing and keeps the form. *Save and Reverse* opens them from the
      entry's date, which covers the reversal. A key that can't open
      accounts earlier (`openAccountEarlier`) gets the sentence under the
      form, nothing saved. The question shows over the full-screen form
- [x] The *Privacy* link to Intuit: **left out**

## Proof

On gl-node 0.7.0 (built 2026-12-02):

- [x] bun test: a page's request (newest first, its offset, *Last*'s
      offset from the total), the pager's words from the total, the filter
      switching to the whole range and back
- [x] Playwright against a 0.7.0 build: the list newest first in
      gl-node's order with *1 - 100 of N*; *Next* and *Last* each one request,
      the page dimmed meanwhile; the filter's matches across the whole
      range; an entry's address off the page; the 10,000-entry company
      (`@large-books`): *All dates* shows its first page in one request,
      *1 - 100 of 10,001* (its entries and the opening balance), *Next* and
      *Last* one request each. Budget: one request when the screen opens;
      first-load JavaScript 243.3 KB

Built before:

- [x] 6b (2026-11-29). bun test: the old app's checks and the new ones,
      exact decimals, amounts as typed, the currency choices, the reversal
      and its date, Clear 0 Value Lines, Export CSV and Paste Excel.
      Playwright on companies of its own with a writing key: New
      transaction → Journal entry → Save and close writes the entry to
      gl-node and the list shows it; the checks stop an entry before
      anything is written; Save and new empties the form, and the same entry
      again is *already in the books*; Save and Reverse writes both; Export
      CSV, Paste Excel, Clear 0 Value Lines; a read-only key is told *Your
      key can't do this.* Budgets: one request (the accounts); 231.4 KB
      first-load JavaScript. Run against a debug gl-node

- [x] bun test: the extra preset, the range's pages (a full page asks
      again), newest first, the amount per currency, the text filter, the
      pager
- [x] Playwright against the seeded companies: the list newest first with
      every column; a date range in the address; the text filter; the pager
      on the large company; an entry's dialog from a click and from its
      address; one request for the default range on 10,000 entries (load
      1,029 ms, LCP 192 ms, CLS 0, on a debug gl-node build; all dates, two
      requests); 237.3 KB first-load JavaScript
