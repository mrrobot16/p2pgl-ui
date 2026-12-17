# Importing a chart of accounts

Status: decided with the maintainer, 2026-12-16. Not built: it waits for
gl-node 0.11.0's `openAccounts` (`docs/api-gaps.md`, item 29).

A company coming from QuickBooks Online brings its chart of accounts: the
CSV it exports is read in the browser, reviewed, and opened in one go.

Old app: *Import accounts* in the ▾ beside *New account* opened a box for
names, one per line, all of one category. QuickBooks has the same menu; the
window follows its *Import leads* (`leads-import-upload.png`,
`leads-import-map-columns.png`, `leads-import-review.png`).

## Opening it

- [ ] *New account* gets a ▾ with *Import accounts*, for a key that may
      `openAccounts`; without it, *New account* stays as it is
- [ ] A full window, *Import accounts*, with × and two steps on top:
      *Upload*, then *Review and confirm*. Closing it with a file read
      asks first, as the other forms do

## Upload

- [ ] A CSV file, chosen or dropped. Nothing leaves the browser before the
      last button
- [ ] Headings it doesn't recognise: a step to match the columns (name,
      type, detail type, description, balance, currency), only then
- [ ] A file that isn't a CSV, is empty or has no accounts says so there

## Review and confirm

- [ ] On top, the counts: to open, already there, with a problem
- [ ] A row per account: a checkbox (all ticked at the start), *Name*,
      *Type*, *Detail type*. All three can be changed on every row, and
      the name is the one screens will show (`ui-name`)
- [ ] The Beancount name comes from the name typed and its type, as *New
      account* makes it; a subaccount (`Parent:Child` in the file) goes
      under its parent
- [ ] A type it doesn't recognise (outside the US QuickBooks says *Cash
      and cash equivalents* for *Bank*): the row is marked and isn't
      opened until a type is chosen; the others don't wait for it
- [ ] Two names that come to one (*R&D* and *R D*), or that differ only in
      capitals, in the file or with the books: both rows marked, and one
      is renamed or unticked before the button works
- [ ] Accounts the books already have are shown as already there, with no
      checkbox, the closed ones as closed
- [ ] Account numbers, a column of their own in the file, are dropped, and
      when it has any a line says they aren't kept. Digits in a name stay:
      they're part of it (*Savings 1234*)
- [ ] QuickBooks' *Opening Balance Equity* is newGL's
      `Equity:Opening-Balances`, never a second account
- [ ] Every account opens on January 1, 1970, balance sheet accounts too,
      so any transaction, however old, can use it. **Differs** from *New
      account*, which asks *As of* for those

## Opening balances

- [ ] *Also bring in opening balances*, off, with under it: *Leave this
      off if you'll import this company's transactions too: the money
      would be counted twice.*
- [ ] On, it asks one *As of* date and the review gets a *Balance* column.
      Balance sheet accounts only, one entry each, as *New account* writes
      it, the other side to `Equity:Opening-Balances`
- [ ] An account already there gets no balance (gl-node skips its entries
      with it), and the review says so
- [ ] A parent's own balance is the file's less its subaccounts' at every
      level, or the money would count twice; the review shows that amount
- [ ] The books in QuickBooks may not be reconciled, so a balance is only a
      start. **Proposed** (2026-12-16, to confirm with the maintainer):
      each *Balance* can be typed over, from a bank statement say, and one
      whose `Bank balance` in the file differs is marked with the bank's
      figure. The bank's isn't used by itself: it's as of the bank's last
      update, not the *As of* date, and a card's has the other sign
- [ ] QuickBooks' sign: positive is the account's usual side, so a card's
      or a loan's positive balance is money owed (a credit), a negative one
      the other way. A blank balance (*Retained Earnings*, every income
      and expense account) is none, and zero writes no entry
- [ ] *Retained Earnings* has no balance in the file, so past profit ends
      up in `Equity:Opening-Balances`: equity's total is the same as in
      QuickBooks, and a line under the switch says where it is

## Opening them

- [ ] The button says how many: *Open 42 accounts*. Beside it, that an
      account can't be removed once it's opened
- [ ] `openAccounts`, at most 500 accounts and 500 entries a call, all or
      none. More go in several calls, parents and
      `Equity:Opening-Balances` first; if a later call is refused, what
      was opened is said, and the same file again skips it
- [ ] A refusal stays in the window, each on its account's row, in
      gl-node's words
- [ ] Done, the window closes on the Chart of accounts with the new ones
      in it: *42 accounts opened. 3 were already there.*, naming any that
      are closed

## The file

As QuickBooks Online (US) exports it, from a real company's chart the
maintainer gave on 2026-12-16. It's private: neither the file nor anything
in it goes in the repo, and the tests use a made-up one of the same shape.

- Plain CSV, no byte order mark; the first row is the headings, with no
  title above and no total below: `Account number`, `Account name`,
  `Account type`, `Detail type`, `Description`, `Currency`, `QuickBooks
  balance`, `Bank balance`, `Lock`. *Lock* isn't used
- A subaccount's name has its parents' before it (`Travel:Airfare`), and
  each parent has a row of its own, of the same type, above it
- A cell with a comma is in double quotes (a detail type has one).
  Balances are plain numbers (`1234.50`, `-200.00`)
- All 109 accounts' types and detail types are ones the UI has, written
  exactly alike, and no two names come to one
- Nothing says an account is inactive
- A parent's `QuickBooks balance` includes its subaccounts', by the
  answers of QuickBooks' support team on its community pages (2026-12-16;
  not its documentation, and one file can't prove it)
- A balance is only as good as the books behind it: in books that aren't
  reconciled an account's `QuickBooks balance` can be far from its `Bank
  balance`
