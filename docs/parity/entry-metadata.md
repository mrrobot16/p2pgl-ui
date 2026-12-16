# Parity: entry metadata and Ref No. (step 17)

Status: checklist written 2026-12-01; decisions by the maintainer
(2026-12-01): *Journal no.* starts blank and offers the next number after
a save; the number shows in the Transactions list's *No.* column, the
entry's dialog and the list's filter; `ui-type` is written, not shown; a
reversal's number is the entry's with *-R*; *Journal no.* takes up to
gl-node's 1,000 characters. The wording below approved by the maintainer
(2026-12-01); built 2026-12-01.

Old app: `journal-form-page.tsx` (*Journal no.*, the title's *#*, the
reversal's `<no.>-R`), `reports-page.tsx` (the drill-down's *Ref #*),
`bank-register/*` (*Ref No.*). QuickBooks: *No.* on its lists
(`expenses-list.png`, `invoices-list.png`), *Ref no.* on its forms.

gl-node 0.6.0 (unit 4): `TransactionInput.metadata` and
`PostingInput.metadata` (`ui-` keys; a value of at most 1,000 characters,
not empty, no control character; part of the entry's content, so of its
txid); `Transaction.metadata`, `RegisterRow.entryMetadata`. The keys are
the UI's conventions, from gl-node's notes
(`011-web-ui-on-gl-node/plan.md`, unit 4): `ui-id` (a UUID), `ui-type`,
`ui-ref`. An entry never changes once written, so what it doesn't carry
when saved it never will.

Marks: `[ ]` to build, `[x]` built and checked, **waiting:** a gl-node API,
**left out:** not backed, **later:** a later step.

## What each entry carries

- [x] `ui-id`: a new UUID for every entry the UI writes, so two entries
      with the same date, lines and memo are two entries, as in QuickBooks
      (until now the books kept one, and the form said so)
- [x] A retry is the same entry: when a save fails (no answer from gl-node)
      and the form is saved again unchanged, it sends the same `ui-id`, and
      gl-node answers `alreadyExisted` if the first one got through. Any
      change to the form after a failed save gets a new `ui-id`, so no two
      different entries share one
- [x] `ui-type`: `journal` on journal entries; not shown anywhere yet (the
      other forms, expense, check and so on, come later). Since 2026-12-07
      the register's entry row writes `check`, `deposit`, `expense`,
      `transfer` and `cc-credit`, and the register shows it as *Type*
- [x] `ui-ref`: the typed *Journal no.*, trimmed; left out when blank
- [x] Bank bookings (*Post* on Bank Transactions) carry none: 0.6.0's
      `classifyBankTransactions` takes no metadata (**waiting:** item 4's
      `ClassifyInput` with lines and metadata); their Ref No. stays blank
- [x] `ui-memo`, on a line: the *Description* typed for it when a bank
      transaction is split (gl-node 0.9.0; `docs/parity/bank-transactions.md`,
      *Split*) or the register's entry row is. At most 1,000 characters; left out when blank; shown under
      the line's account in the transaction window
- [x] `ui-dim-project`, on a line: the id of its project, since 2026-12-15
      (`docs/parity/projects.md`, part 2). The form writes it on income and
      expense lines only, as do Bank transactions' details and *Split*
      (part 4) and the register's row and its split lines (part 5)

## Journal Entry form

- [x] *Journal no.* beside *Journal date*, as the old app: blank when the
      form opens; optional; at most 1,000 characters (gl-node's limit),
      else *Journal no. can be at most 1,000 characters.* under the memo,
      with the form's other checks; anything else gl-node refuses shows its
      refusal there, as today
- [x] After *Save and new*: the next number when the one saved was a whole
      number (`7` → `8`, `007` → `008`), else blank. gl-node has no query
      for the last number used, so a new form starts blank
- [x] The title: *Journal Entry #7* with a number, *Journal Entry* without
- [x] *Save and Reverse*: the reversal carries its own `ui-id`, `ui-type`
      `journal`, and `ui-ref` `<no.>-R` (none without a number). A retry
      after *The entry was saved, but its reversal wasn't* sends both again
      with their `ui-id`s: the first comes back `alreadyExisted`, the
      reversal is written once
- [x] An answer of `alreadyExisted`: the toast *Journal entry saved*, with
      *It had reached the books before the connection dropped; it's there
      once.* The old *This journal entry is already in the books … Change
      the memo to record another.* goes: a look-alike entry is now its own
- [x] *Copy* (a new tab with these lines) and *Paste Excel*: the lines only;
      the new form has its own `ui-id` and a blank *Journal no.*

## Where the number shows

- [x] Transactions list: *No.* between *Date* and *Payee*, as QuickBooks;
      blank for an entry without one
- [x] The entry's dialog: *No.* after the date when it has one
- [x] The list's text filter also matches the number: *Filter by number,
      payee, description or account* (the box 390 px wide, for the longer
      words)
- [x] The register: *Ref No.* (blank until now)
- [x] The report drill-down: *Ref #* (a dash until now; still a dash
      without one)

## Requests

- [x] No new requests: the list, the dialog, the register and the
      drill-down ask for the entry's metadata in the request they already
      make

## Proof

- [x] bun test: the entry's metadata (`ui-id`, `ui-type`, `ui-ref` only
      when typed, trimmed); the reversal's; the next number (`7`, `007`,
      `A-7`, blank); a retry reusing the `ui-id` only when nothing changed;
      the 1,000-character check
- [x] Playwright against a 0.6.0 build of gl-node: saving no. 7, seen in
      the list's *No.*, the dialog, the filter, the register and the
      drill-down; *Save and new* offering 8; the same entry saved twice
      making two rows; a save whose answer is lost (Playwright drops it
      after gl-node has it), saved again: one entry, *Journal entry saved*;
      *Save and Reverse* with 7 giving 7-R. Budgets: the Transactions
      list and register still one request; first-load JavaScript within
      250 KB (Bank Transactions 249.4 KB, the list 244.9 KB, the register
      246.8 KB, the form 240.6 KB)
