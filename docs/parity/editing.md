# Parity: editing and deleting transactions

Status: checklist decided with the maintainer, wording approved,
2026-12-08. gl-node took the UI's four asks into 0.10.0 (2026-12-11,
`docs/api-gaps.md` item 23). Its other new parts (the bank's changes,
*posted again*, total prices, `ENTRY_DELETED`) were added, wording
approved, 2026-12-11. gl-node 0.10.0 was tagged 2026-12-13 (`v0.10.0`,
72030a7): its schema has every name below, and the end-to-end tests pass
on it unchanged.

Built in five parts (`docs/plan.md`, step 30), the maintainer, 2026-12-13:

1. *Who may*, *Part 1: the transaction's window* (but *Edit*), *Deleting
   one from the bank*, and the refusals a delete can get, with the move to
   0.10.0
2. Part 1b: *When the bank changes a posted transaction*, after part 1:
   its buttons delete (built 2026-12-14)
3. *Part 2: editing in the form*, with *Edit* and *Editing one from the
   bank*
4. *Part 3: editing in the register*
5. *Part 4: Undo, several at once, the deleted list*

Old app: `src/components/bank-register/edit-transaction-form.tsx`,
`register-table.tsx` (the edit row, *Batch*), `journal-form-page.tsx` and
`bank-transactions-page.tsx` (*Undo*). QuickBooks:
`bank-transactions-posted-tab.png`.

gl-node 0.10.0 (openledger-v2 entry 014, its draft of 2026-12-08):
`editTransaction`, `deleteTransactions`, `entryHistory`, `deletedEntries`,
`Transaction.entryId` and `current`, `Posting.bankLine`,
`TransactionDeletion.bankOutcome`; and, added 2026-12-11,
`Transaction.bankChange` and `RegisterRow.bankChange`, `journalPage`'s
`bankChanged`, `bankInbox { bankChanged }`, `Posting.totalPrice`,
`assertionAccount` and `assertionDate`. To the person it's an edit or a
delete; in the books nothing is changed or removed: the old version is
reversed and, for an edit, the corrected one added.

Marks: `[ ]` to build, `[x]` built and checked, **left out:** not shown,
**waiting:** a gl-node API.

## Who may

- [x] *Edit* shows for a key `me` allows `editTransaction`, *Delete* and
      *Undo* for `deleteTransactions`: write and admin keys. A read key
      sees the history and the deleted list, and changes nothing. *Built
      for Delete and the history (part 1, 2026-12-13), Edit (part 2,
      2026-12-14), the register's row (part 3, 2026-12-14): a read
      key's click opens the window; and Undo, the checkboxes and the
      deleted list (part 4, 2026-12-15): a read key has no checkboxes*

## Part 1: the transaction's window

The window the Transactions list, P&L Detail, the Statement of Cash Flows
and, for a read key, the register open. (The Statement of Cash Flows opens
none: its drill-down lists the lines. The register opens it for a read
key, and for a row the bank changed; for a key that can edit, a row opens
in place, part 3.) It loads with its first click or address, from
`entryHistory`: the list's own copy shows while it does.

- [x] *Edit* (opens the form, part 2, and comes with it) and *Delete*.
      *Delete built (part 1, 2026-12-13)*, left of *Reverse*, for an entry
      in the books. *Edit built (part 2, 2026-12-14)*, first, left of
      *Delete*
- [x] *Delete* asks: *Delete this transaction?* / *It leaves your books and
      reports. Its history is kept.* [*Cancel*] [*Delete*]. Toast
      *Transaction deleted*; the list or report behind it reloads
- [x] *History*, newest first: *Deleted by Ben, 12/09/2026, 9:15 AM*,
      *Edited by Ben, 12/08/2026, 3:04 PM*, *Entered by Ana* (gl-node has
      no time for that one). Each opens that version, read-only. A change
      that lost to another server's says *Not used: another change came
      later*. gl-node gives the latest 100. A change by the node's
      operator key (gl-node's `by` is null only for that key): *Edited by
      Operator, 12/08/2026, 3:04 PM* (the maintainer, 2026-12-14). The
      first version with no `enteredBy` says only *Entered*: gl-node
      leaves it out for the operator key but also for an entry typed into
      the `.bean` or written before people had keys. A version opened
      shows its line above it and *Back to the transaction*
- [x] A bank transaction deleted and posted again from Pending
      (`POSTED_AGAIN`): *Posted again from Bank transactions by Ben,
      12/10/2026, 10:02 AM*, which opens that version, read-only
- [x] An old link (`?txid=` of an earlier version) opens the transaction
      as it is now; a deleted one's shows it as it was, with who deleted
      it and when, and no *Edit* or *Delete* (nor *Reverse*). The delete's
      line (*Deleted by Ben, 12/09/2026, 9:15 AM*) sits above the details

## Deleting one from the bank

- [x] The question gets *In Bank Transactions:* *Back to Pending* (chosen
      at first) or *Exclude it*
- [x] The toast says where it went (`bankOutcome`): *Transaction deleted.
      It's back in Pending.* / *Transaction deleted and excluded.* /
      *Transaction deleted. Your bank has removed it, so it isn't in
      Pending.* / *Transaction deleted. It will be back in Pending once
      your bank's server syncs.*
- [x] With its bank disconnected (`BANK_NOT_CONNECTED`): *This bank isn't
      connected, so it can't go back to Pending.* Only *Exclude it* works:
      said in the window, and the next question offers only *Exclude it*,
      with the same words under it

## When the bank changes a posted transaction (part 1b)

The bank may later send a posted transaction with another date or amount,
or withdraw it. The books don't change by themselves; gl-node marks the
entry (`bankChange`), and following the bank means deleting it.

- [x] The window, changed (`CHANGED`): *Your bank changed this
      transaction: now 12/03/2026, -$45.10. It was posted as 12/02/2026,
      -$45.00.* [*Use the bank's version*] deletes it back to Pending, with
      no question; the toast as `bankOutcome` says (*Transaction deleted.
      It's back in Pending.*, and the others above)
- [x] The window, withdrawn (`REMOVED`): *Your bank withdrew this
      transaction. It's still in your books.* [*Delete it*] asks the usual
      question; toast *Transaction deleted. Your bank has removed it, so it
      isn't in Pending.* Its *Delete* asks the usual question too, with no
      *In Bank Transactions:* choice: it can't go back to Pending
- [x] The buttons are for a key that may delete; a read key sees the note
- [x] A badge on the register's row and the *Posted* tab's: *Changed by
      bank* or *Removed by bank*, in the old app's badge style; its tooltip
      *Your bank now has 12/03/2026, -$45.10.* or *Your bank withdrew it.*
      In *Memo* on the register, as the Transactions list's *Needs review*
      sits in *Description*; in *Bank description* on *Posted*. Changed is
      the warning badge, withdrawn the danger one
- [x] Bank Transactions' header: *3 changed by your bank* (every bank's,
      `bankInbox { bankChanged }`), hidden at 0. It opens *Posted* with only
      the chosen account's (`bankChanged: true`); *Show all* clears it.
      A link beside the header's buttons; *Posted* says *Only the
      transactions your bank changed.* beside *Show all*, and with none,
      *No posted transactions changed by your bank.* It picks them from the
      tab's own answer (each entry's `bankChange`), the rows
      `bankChanged: true` gives, with no second request; kept in the
      address (`posted=changed`), and another tab clears it
- [x] The Transactions list: *All transactions* ▾ *Changed by bank*; empty,
      *No transactions changed by your bank.* A *Show* select beside the
      dates, as the report filters' (its label above, the same height),
      kept in the address (`show=changed`); gl-node filters
      (`journalPage(bankChanged: true)`), the search too
- [x] Only the server with the banks knows: on any other, gl-node gives
      null and none of this shows

## Part 2: editing in the form

- [x] *Edit* opens the full-screen journal entry form, filled in, for every
      transaction, whatever its type. Closing it goes back where it was
      opened, as it was left. *Its address is `/app/journal?edit=<txid>`;
      an old version's txid opens the entry as it is now, a deleted one's
      says* Someone deleted this transaction.
- [x] **new**, for new journal entries too: *Payee* beside *Journal no.*,
      and a *Description* for each line (`ui-memo`). *The Description
      column takes the empty one after Credits; Export CSV and Paste Excel
      carry it as a fourth column, Copy too*
- [x] What the form doesn't show is sent back as it was: the flag, tags,
      links, and the entry's and lines' other `ui-` keys. *The entry keeps
      its own `ui-type` (a check stays a check)*
- [x] A transaction with lines in several currencies: each line has its
      own currency, with a total for each. The others keep the one
      *Currency*. *A new line starts in the currency the accounts use
      most. With several currencies, or a cost or price, the form doesn't
      check debits against credits: gl-node weighs them, and says why in
      its words*
- [x] A line with a cost or a price shows it, its amount greyed. Its
      account and everything else can change. *Under the account: Cost
      $150.00, Price $1.10; no copy button*
- [x] A line with a total price (`@@`, `Posting.totalPrice`) is greyed
      whole, with no remove, and under it: *This line has a total price, so
      it can't change. To change it, delete the transaction and enter it
      again.*
- [x] Buttons: *Cancel*; *Print* and *More* (*Copy*, *Delete*, *History*);
      *Save and close*. *Clear*, *Save and new* and *Save and Reverse* are
      for new entries. *The toolbar keeps Export CSV; Paste Excel, which
      replaces every line, is for new entries. History opens the window
      over the form, without its buttons*
- [x] Toast *Changes saved*. Closing with changes typed asks *Discard your
      changes?* / *What you typed won't be kept.* [*Keep editing*]
      [*Discard*]; in the register too. *The form built; the register is
      part 3. Saved with nothing changed, it closes without sending*
- [x] The checks, and the dialog for an account that opens later, are the
      ones for entering

## Part 3: editing in the register

- [x] For a key that can edit, clicking a row opens it in place: the row
      of *Add check*, filled in, its split lines too, with *Delete*,
      *Edit* (the form), *Cancel* and *Save*. *Built 2026-12-14. Toast
      *Changes saved*; saved with nothing changed, it closes without
      sending. Closing with changes, opening another row or *Add check*
      asks* Discard your changes?*; Escape closes too. What the row
      doesn't show goes back as it was: the flag, tags, links, the
      entry's and lines' other `ui-` keys, and the other line's
      description. A line's project is shown and sent as chosen
      (2026-12-16, `docs/parity/projects.md`, part 5). A row the bank
      changed or withdrew opens the window
      instead: its note and* Use the bank's version *are there (kept so, the
      maintainer, 2026-12-18)*
- [x] The type is greyed, as in the old app and QuickBooks. *An entry the
      row can't hold as its type (a journal entry, a check paid into the
      account, a transfer split, the bank feed's) shows its own type, or
      none, with both amount columns open, and keeps its `ui-type`*
- [x] One that doesn't fit the row opens the form: several lines on this
      account, several currencies, or a cost or price. *Also a total
      price, a nil amount, and a bank entry whose bank line is among
      several on the other side. Closing the form comes back to the
      register*
- [x] An edited transaction keeps its place within its day (gl-node)

## Editing one from the bank

- [x] In the row and the form, its date and the bank's line (account and
      amount) are greyed, with *The date and amount come from your bank.*
      Payee, category, memo, No. and the split can change; it stays posted.
      *Built in the form (part 2, 2026-12-14): the note under the date; the
      bank's line keeps its currency and can't be removed. In the row (part
      3, 2026-12-14): the note left of the buttons; the bank's line is
      the register's own (date and amount greyed) or the one other line
      (its account greyed too, and no split)*

## When a change is refused

- [x] Changed by someone else meanwhile (`NOT_CURRENT`): *Someone changed
      this transaction while you were editing it.* [*Show the latest*],
      which replaces what was typed; until then it stays. Deleted: *Someone
      deleted this transaction.* *Built for Delete (part 1, 2026-12-13)*:
      the same words in the window, whose *Show the latest* shows the
      entry as it is now; deleted, the window shows it deleted at once.
      *Built in the form (part 2, 2026-12-14) and the register's row (part
      3, 2026-12-14), whose* Show the latest *fills it in again; for one of
      several (part 4, 2026-12-15)*: *Someone changed this transaction.*
- [x] `BREAKS_BALANCE_ASSERTION`: *This would break a balance check on
      Assets:Bank dated 06/30/2026.* The account and date come as
      `assertionAccount` and `assertionDate` in 0.10.0 (`docs/api-gaps.md`
      item 23); without them, gl-node's own words. The account as shown
      (*Assets › Bank*). *Built for Delete (part 1, 2026-12-13), the
      form (part 2, 2026-12-14), the register's row (part 3) and several
      at once (part 4)*
- [x] `TOTAL_PRICE`: *A line with a total price can't change. To change
      it, delete the transaction and enter it again.*
- [x] `ENTRY_DELETED`: *This transaction was deleted while it was being
      saved, so it wasn't saved.* What was typed stays. gl-node gives it
      to `appendTransaction` only: a late retry of a save whose entry was
      deleted since
- [x] Anything else in gl-node's words, what was typed kept. A save with no
      answer can be sent again: gl-node writes it once. *Built for Delete
      (part 1, 2026-12-13)*: said in the window; *the form (part 2,
      2026-12-14)*, under the memo; *the register's row (part 3)*, left of
      its buttons; *several at once (part 4)*, in the window that names each

## Part 4: Undo, several at once, the deleted list

- [x] Bank Transactions' *Posted* tab: *Undo* on each row, and checkboxes
      with one *Undo* for those ticked. No question. *Transaction moved
      back to Pending* / *12 transactions moved back to Pending*. Where it
      can't go back, the words above. *Built 2026-12-15*, in QuickBooks'
      places (the checkbox first, *Action* last). One the bank withdrew is
      deleted all the same, and the toast says it isn't in Pending
- [x] The register and the Transactions list: checkboxes, and *Delete* once
      some are ticked, up to 100. *Delete 12 transactions?* / *They leave
      your books and reports. Their history is kept.* With any from the
      bank, the choice above, for all of those. Toast *12 transactions
      deleted*; with some refused, *10 deleted, 2 not deleted*, then each
      one and why. *Built 2026-12-15:* the ticks are the page's shown (100
      rows), so another page, date, search or choice starts with none;
      *Delete* is in the bar at the bottom, as in Bank Transactions. Some
      refused open a window, which stays until it's closed, with each one's
      date and payee and why; those stay ticked. One ticked is asked and
      answered as in its window. An entry with several lines in a register
      is ticked, and deleted, once; the one open to edit isn't among those
      ticked. Which are from the bank is asked when *Delete* is clicked
      (`journalPage`'s `linkPrefix`), since a register's row doesn't say
- [x] The Transactions list: *All transactions* ▾ *Deleted*, the latest
      deleted first, with *Deleted by* and *Deleted on*. A row opens its
      window. *Dates* and the search are greyed (gl-node filters neither).
      *No deleted transactions.* The choice comes back as it was left.
      *Built 2026-12-15:* *Deleted by* says *Operator* for the node's
      operator key, as the history does

## Left out

- Void, restoring a deleted transaction, editing several at once, cleared
  marks and reconciliation: not in gl-node 0.10.0

## Proof, for each part

- [x] bun test: a transaction to the form and back with nothing lost
      (flag, tags, links, keys, costs, currencies), what fits the register
      row, the history's lines, each refusal's words
- [x] Playwright on a real 0.10.0 node: an edit and a delete from each
      place, with the registers' and reports' figures after; two people on
      one transaction; a balance check; an old link; a read-only key; some
      of a batch refused
- [x] Plaid's sandbox: edit, delete both ways, *Undo*, and posting again
- [x] Screenshots in light and dark; one request a screen; within 250 KB

Part 1 (2026-12-13): `src/lib/transactions/entry-history.test.ts` and
`delete-entry.test.ts` (the history's lines, the toasts, each refusal's
words); `tests/e2e/app/delete-entry.spec.ts` on gl-node 0.10.0 (a delete
from the Transactions list, the register and P&L Detail with the figures
after, an edit's history and its old link, a deleted one's link, two
people on one transaction, a balance check on `seeded-checks`, a read key,
and in Plaid's sandbox both ways, posting again and an account no longer
mapped). The window loads with its first click or address, so the
Transactions page went from 248.4 to 245.3 KB.

Part 2 (2026-12-14): `src/lib/transactions/edit-entry.test.ts` (a
transaction to the form and back with nothing lost: flag, tags, links,
keys, payee, descriptions, costs, prices, a total price, a bank line,
currencies; what counts as a change; each refusal's words) and
`src/lib/gl-node/client.test.ts` (a refusal's `currentTxid`,
`assertionAccount` and `assertionDate`); `tests/e2e/app/edit-entry.spec.ts`
on gl-node 0.10.0 (a new entry's payee and descriptions; no *Edit* for a
read key; an edit from the Transactions list back to its window, with
what the form doesn't show kept; *Discard your changes?*; several
currencies and a cost; a total price, written through the `.bean`; two
people on one transaction, changed then deleted; *More*'s *History* and
*Delete*; a balance check on `seeded-checks`; and in Plaid's sandbox, one
from the bank). The budgets have *editing a transaction*: one request
for the entry and the accounts. Loading the two forms as one chunk after
the page took the Journal Entry page from 248.0 to 238.0 KB; as two
chunks, every page's shared chunk split and grew 1.1 KB.

Part 1b (2026-12-14): `src/lib/transactions/bank-change.test.ts` (the
note's, badges' and header's words), `inbox.test.ts` and
`journal-range.test.ts` (the Posted rows' `bankChange`, the header's
count, *Changed by bank* sent to gl-node); `tests/e2e/app/bank-change.spec.ts`
on gl-node 0.10.0 in Plaid's sandbox: two transactions posted, one then
changed by the bank and one withdrawn; the register's and *Posted*'s
badges and tooltips, the header's count opening *Posted* with only those
and *Show all*, the Transactions list's *Changed by bank* (and a company
with none), a read key's note with no button, *Use the bank's version*
back in Pending as the bank has it now, and *Delete it* with nothing back
in Pending. Plaid's sandbox can't change one transaction on demand, so the
test writes what gl-node would have heard into the company's bank inbox
file (`bankChanges`, as gl-node's `bank_inbox.rs` keeps it at the tag)
and restarts that company alone (`restartLedger`); everything after is
gl-node's own. Screenshots in light and dark. The register went from
248.2 to 249.3 KB (the badge and its tooltip): parts 2 and 3 need room
made there first.

Part 3 (2026-12-14): `src/lib/register/edit-row.test.ts` (an entry to the
register's row and back with nothing lost: flag, tags, links, keys, the
other line's description, a split's descriptions and keys; the type kept
when the row can't hold it as one; a bank entry's greyed fields; what
doesn't fit; what counts as a change); `tests/e2e/app/edit-register.spec.ts`
on gl-node 0.10.0 (a read key's window; a write key's row filled in,
saved, its other fields kept and its place in its day; *Discard your
changes?*, Escape, and another row; a split's description; one with
several currencies opening the form, and *Edit*; *Delete* in the row; two
people on one entry, with *Show the latest*; and in Plaid's sandbox, one
from the bank). The register tests that opened the window with a write
key now use the row, its *Delete* with the bank's question too. The
two rows, to add and to edit, load as one chunk with the first click;
`next/navigation` in it split the code every page shares, adding 1 KB to
every page, so the screen hands the row its router. The register went
from 249.3 to 248.6 KB; every other page grew 0.2 KB (the shared chunk's
modules in another order).

Part 4 (2026-12-15): `src/lib/transactions/delete-several.test.ts` (the
question, the toasts and the refusals' words for *Delete* and *Undo*, 100
a call and a call that fails part-way, which ticked ones are from the
bank); `tests/e2e/app/delete-several.spec.ts` on gl-node 0.10.0 (two
deleted from the Transactions list; a search starting with none ticked;
the deleted list for a read key, in one request, its order, *Operator*,
the greyed filters and the list back as it was; a company with none; one
deleted with two refused, changed and deleted by someone else meanwhile;
in the register, an entry with two lines, one open to edit and the balance
after; and in Plaid's sandbox, *Undo* on a row, for two and for one the
bank withdrew, deleting some from the bank with *Exclude it*, and with
their account no longer mapped). The budgets have *the deleted
transactions*. The bar, the question and the deleted list load when
they're first needed, as does the register's *Changed by bank* badge: the
register went from 248.6 to 249.7 KB, Bank transactions from 249.1 to
249.2 KB, the Transactions list stayed at 246.1 KB.
