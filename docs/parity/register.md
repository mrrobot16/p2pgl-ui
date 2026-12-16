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

Step 15 was **read-only**. Entering a transaction in the register's own
row (the old app's inline *Add check*, *Deposit*, …) is *Entering
transactions*, below; editing and deleting one came with gl-node 0.10.0.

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
      positive. QuickBooks' *+ Expense* ▾ quick-add: step 31
      (`docs/parity/bank-transactions.md`, *Quick-add*); *Reconcile*: **waiting:** reconciliation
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
      *Account* (beneath Ref No.; since 2026-12-07,
      *Type* there and *Account* beneath Payee)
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
- [x] **new** (the maintainer, 2026-12-07): The account, *Dates* and the
      page come back as they were left, from the address and the tab's
      memory: see `docs/parity/app-shell.md`, *coming back to a page as it
      was left*

## Entering transactions

Decided with the maintainer, 2026-12-07, wording approved; built the same
day. The old app's
entry row (`add-transaction-form.tsx`, `action-toolbar.tsx`,
`transaction-type-policy.ts`), on gl-node 0.9.0's `appendTransaction`.

**The button**

- [x] *Add check* ▾ above the table, for a key `me` lets write
      (`appendTransaction`); a read key doesn't see it. The menu picks the
      type: *Add check*, *Add deposit*, *Add expense*, *Add transfer*,
      *Add CC credit*
- [x] Bank accounts: Check, Deposit, Expense, Transfer. Credit cards:
      Expense, CC credit, Transfer. Other accounts: Transfer. Each menu
      also has *Journal entry*, which opens its form. An asset with no type
      recorded (made outside the app) is offered a bank's
- [x] **changed:** Other current assets (prepaids, inventory, petty cash)
      also take an Expense: *Add expense* ▾ with *Expense*, *Transfer* and
      *Journal entry*, as QuickBooks' Expense may be paid from one. The row
      is a bank's Expense row: *Ref No.* (optional), *Payee*, *Account*
      (any but the register's own), *Memo*, and the amount under
      *Payment*, which lowers the asset. No Check (a check is drawn on a
      bank) and no Deposit (QuickBooks deposits into banks only; money
      coming in is a Transfer or Journal entry). Fixed assets and other
      assets keep Transfer
- [ ] Sales receipt, Receive payment, Bill payment, Refund: **waiting:**
      the store (015)

**The row**

- [x] It opens at the top of the table, dated today: *Date*, *Ref No.*
      with the type under it, *Payee* with *Account* under it, *Memo*, the
      two amounts; *Cancel* and *Save* (*Saving...*). Once the company has
      projects, *Project* under *Memo*, and a *Project* column in the split
      lines (2026-12-16, `docs/parity/projects.md`, part 5)
- [x] *Ref No.*: a check starts at one more than the highest check number
      among the rows on screen; other types start blank. Can be changed;
      saved as `ui-ref`
- [x] **changed:** *Payee* suggests the payees of the rows on screen and
      takes any name. Choosing one fills *Account*, while it's empty, with
      the account last used for that payee
- [x] *Account*: every open account but this one, with *+ Add new*; for a
      transfer, balance sheet accounts only
- [x] Check and Expense take the money-out column, Deposit and CC credit
      the other; the unused one is greyed. A transfer takes either
- [x] A currency choice only when the account takes several
- [x] *Split into multiple accounts* / *Use a single account instead*, not
      for a transfer: lines under the row, 2 to 100, as the bank split's
      (*Add lines*, *Difference*, what's left filled in, minus lines, a
      description per line as `ui-memo`)
- [x] **new:** on an account a connected bank imports to: *This account
      imports from your bank. When the bank brings this transaction in,
      exclude it there so it isn't counted twice.* None where the node
      can't say (`connectedBanks` refused)

**Saving**

- [x] Errors, on *Save*: *Date is required.*, *Select an account.*, *Enter
      an amount.*, *Amounts are numbers, like 1250.50.*, *The lines must
      add up to $120.00.*; gl-node's refusals in its words, the row kept
- [x] An account that opens after the date: the bank inbox's dialog (*Open
      Supplies earlier?*), one for them all, then it saves
- [x] The entry carries `ui-id`, `ui-type` (`check`, `deposit`, `expense`,
      `transfer`, `cc-credit`) and `ui-ref`. A retry after no answer sends
      the same `ui-id`, so it's never saved twice
- [x] Toast *Check saved* (*Deposit saved*, …); the register reloads.
      **changed:** a new row is ready: the same type and date, the next
      check number, the rest blank
- [x] **changed:** closing a typed row asks *Discard this transaction?*:
      *What you typed won't be kept.*, with *Keep editing* and *Discard*;
      so does *Journal entry* in the menu, which leaves the register
      (**fixed** 2026-12-08)
- [x] Editing and deleting: `docs/parity/editing.md`, parts 3 and 4
      (built 2026-12-14 and 2026-12-15)

**The table**

- [x] **changed:** QuickBooks' and the old app's layout: *Type* under *Ref
      No.*, *Account* under *Payee* (it was under *Ref No.*). *Type* is
      blank on an entry without one, such as the bank feed's
- [ ] *✓* (cleared) and attachments: **later**

**Proof**

- [x] bun test: the types per account, which side each amount posts to,
      the next check number, a payee's last account, the checks on *Save*.
      Playwright against gl-node: each type, a split, a late account, the
      bank note, a retry saved once, a read key. Screenshots in light and
      dark. The row loads when *Add* is clicked; the page within 250 KB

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
