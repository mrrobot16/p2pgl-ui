# Parity: the register (step 15)

Status: checklist written 2026-12-01; the wording below approved by the
maintainer (2026-12-01); built 2026-12-01.

Old app: `src/app/(app)/register/page.tsx`,
`src/components/bank-register/*` (its layout, the two-row table header,
the account selector, the register's title by account, the pager).
QuickBooks has no screenshot of it here; its structure is the old app's,
which followed QuickBooks' (*Bank Register*, *Ending Balance*, Date / Ref
No. / Payee / Memo / Payment / Deposit / ✓ / Balance over Type / Account).

gl-node 0.6.0: `register(account, from, to, where, oldestFirst, limit,
offset)`, newest first, each row with the account's balance just after it
from its first entry whatever the filters, its other accounts, and the
entry's and line's metadata; any key. No count: `registerPage` (with its
`total`) comes after 0.6.0 (`docs/api-gaps.md` item 13), so the pager
says no total until then. gl-node 0.7.0: `registerPage(…)` answers `{
rows total }` from one read (the maintainer, 2026-12-02: built with the
Transactions list's step; the old app's pager words approved).

This step is **read-only**. Entering a transaction in the register's own
row (the old app's inline *Add check*, *Deposit*, …) is **later**, with
the entry forms; correcting one waits for corrections (014). Entries go in
through *New transaction* › *Journal entry* meanwhile.

Marks: `[ ]` to build, `[x]` built and checked, **waiting:** a gl-node API,
**left out:** not backed, **later:** a later step.

## Route and frame

- [x] `/app/register?account=Assets:Bank:Checking` (the old
      `/register?accountId=`), inside the All apps frame, not in the sub
      menu (QuickBooks and the old app have no entry of their own for it)
- [x] Breadcrumb *Accounting / Chart of accounts / <register title>*, and
      *< Back To Banking* for a bank or credit card account
- [x] Title by the account's type, as the old app: *Bank Register*,
      *Credit Card Register*, *Asset Register* (other asset types),
      *Liability Register*, *Equity Register*; an account without a type,
      by its root
- [x] Under the title, the account selector (the old *Register bank*): the
      open balance sheet accounts; choosing one changes the address
- [x] Top right, *Ending Balance*: the account's balance after its latest
      line (gl-node's), per currency; Liabilities and Equity shown
      positive. QuickBooks' *+ Expense* ▾ quick-add: **left out** (the old
      app's were placeholders); *Reconcile*: **waiting:** reconciliation
- [x] An address with no account, or one that isn't open or isn't a
      balance sheet account: *Choose an account to see its register.* with
      the selector

## Toolbar

- [x] *Dates*: the period choices of Transactions, *All dates* by default
      (the register shows everything, newest first); in the address
- [x] The old filter popover's other fields (type, reconcile status,
      amount): **left out** (no transaction types, no cleared flags)

## Table

- [x] Two header rows, as the old app and QuickBooks: *Date*, *Ref No.*,
      *Payee*, *Memo*, then the two amount columns, *Balance*; under them
      *Account* (beneath Ref No.)
- [x] The amount columns by the account, as QuickBooks names them: *Payment*
      / *Deposit* for asset accounts (money out / in); *Charge* / *Payment*
      for a credit card (owed more / less); *Increase* / *Decrease* for
      other liabilities and equity
- [x] *Date* `MM/DD/YYYY`; *Payee*; *Memo* (the entry's narration); the
      line's amount in its column with its currency; *Balance*: the
      account's balance after the row, per currency (shown positive for
      Liabilities and Equity), *(rounded)* beside one gl-node rounded once
- [x] *Account*: the entry's other account (`Assets › Bank`), or *-Split-*
      when it has several, as QuickBooks
- [x] An entry flagged `!` (needs review) shows the Transactions list's
      marker beside its date
- [x] *Ref No.*: the entry's number (`ui-ref`, step 17,
      `docs/parity/entry-metadata.md`), above *Account*; blank without one;
      *Type*: **left out** (a Beancount entry has no type); *✓*
      (cleared, reconciled): **waiting:** a decision on cleared and
      reconciled flags (`docs/api-gaps.md`, *Needs a decision*)
- [x] A row opens the entry in the Transactions screen's dialog (read
      only), kept in the address (`&txid=`)
- [x] Empty: *No transactions in this register.* (with a date range: *No
      transactions in these dates.*); loading: skeleton rows; failure: the
      connection message with *Try again*

## Pages

- [x] 100 rows a page, newest first; *Previous* / *Next*, and *1-100* (no
      *of N*: 0.6.0 gives no count). The screen asks for 101 rows to know
      whether a next page exists, never adding anything up
- [x] One request: the page, and when a date range is chosen, the latest
      line for *Ending Balance* in the same request (aliased)
- [x] **gl-node 0.7.0:** the old app's pager, now that there's a total
      (the maintainer, 2026-12-02): *Go to: 3 of 12*, *‹*, *First*,
      *Previous*, *201-300 of 1,156*, *Next*, *Last*, *›*, greyed at the
      ends; from `registerPage`'s `total`, no longer 101 rows asked for to
      see whether a next page exists; *Last* asks for the last page
      straight away. Still one request (the page and *Ending Balance*)
- [ ] **new** (the maintainer, 2026-12-07): The account, *Dates* and the
      page come back as they were left, from the address and the tab's
      memory: see `docs/parity/app-shell.md`, *coming back to a page as it
      was left*

## Getting there

- [x] Chart of accounts: *View register* in the *Action* column for
      balance sheet accounts, before the ▾ (QuickBooks), for every key
      (reading a register needs no write key); income and expense accounts
      get *Run report* in step 16
- [x] Bank Transactions: *Go to bank register* beside the tabs
      (QuickBooks), for the selected card's ledger account

## Proof

- [x] On gl-node 0.7.0: bun test, the pager's words and its pages from the
      total; Playwright, the old app's pager on the 10,000-entry company
      (`@large-books`: *1-100 of N*, *Last* in one request)

Built before:

- [x] bun test: the title by type, the column names and which column a
      line goes in, *-Split-*, the pager from 101 rows
- [x] Playwright against a 0.6.0 build of gl-node: View register from the
      chart; a bank's rows newest first with the right columns, *-Split-*,
      *Needs review* and the running balance; a card's *Charge* /
      *Payment* shown positive; a date range, and none in it; paging past
      100 rows on the 10,000-entry company; a row opening its entry; Go to
      bank register from Bank Transactions; addresses for no account, an
      income account and one that doesn't exist; a read key sees the
      register and View register. Budget: one request; 246.4 KB first-load
      JavaScript
