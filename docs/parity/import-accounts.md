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
- [ ] Account numbers (*1000 Checking*) are dropped, and a line says the
      file's numbers aren't kept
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

## To settle with a real file

No export is in the project yet (asked for, 2026-12-16):

- The exact headings, and lines above or below the table
- How a subaccount and an account number are written
- The sign of a credit card's or a loan's balance
- Whether a currency column is there, and inactive accounts
