# What the UI needs and gl-node lacks

Status: 2026-12-14, after gl-node 0.10.0 (first written 2026-11-24). For the
session that builds gl-node's API (openledger-v2 entry 011 and after). Each
line names the screen that waits for it; the screen shows nothing in its
place until it exists.

Each entry is labelled for the node side, which picks its next unit from
this list and writes down the exact GraphQL addition for us to comment on
before building it:

- **blocked: needs endpoint X**: a screen or action the latest release
  can't do.
- **needs a decision**: it changes existing rows, which an append-only,
  signed ledger doesn't allow as such; it needs a product decision before
  anyone designs an endpoint.

## Needs a decision

Screens and actions of the old app (and QuickBooks) built around changing
rows. Listed so they aren't built as workarounds; each waits for a product
decision on how it works on an append-only ledger.

- Editing and deleting a transaction, and *Undo* on a posted bank
  transaction: *decided (2026-12-08), item 23; shipped in 0.10.0.*
  Voiding still waits: *planned for 0.11.0* (gl-node session,
  2026-12-15; openledger-v2 entry 016), with restoring and batches
- Restoring a deleted transaction: *built on gl-node's main, not tagged
  yet* (2026-12-15): `restoreTransactions(txids)`, at most 100, each on
  its own, by the txid `deletedEntries` gives; `RESTORED` in the history.
  Its refusal `NOT_DELETED` becomes `NOT_RESTORABLE` with voiding, before
  any release. The UI adds *Restore* to the deleted list once it's in a
  release. Today the deleted list can't say the bank had withdrawn an
  entry, so the UI can't ask before restoring it. *Proposed by the
  gl-node session (2026-12-15), shipped in 0.11.0:* the withdrawal is
  kept, `deletedEntries`' transaction shows `bankChange` `REMOVED`, and
  one restored anyway is marked again. *Decided (the maintainer,
  2026-12-18):* restoring one the bank withdrew, alone or by undoing a
  batch, asks first, naming them, with *Restore anyway* and *Cancel*
- Batch edits (batch actions on several rows at once): *planned for
  0.11.0* (entry 016): `changeTransactions`, at most 100 edits, voids,
  deletes and restores, all or none, and `undoBatch`. What the old
  register's *Batch* did and the UI session's comments on the draft went
  to the gl-node session on 2026-12-15, and all were taken (its plan,
  *What the UI session said*): among them `transactions(txids)` to read
  100 entries at once, a change that changes nothing skipped, every
  refusal at once, and the undo of a void as a restore. The old
  *Reconcile Status* field waits for cleared marks; the old *Select all*
  of every matching row becomes the page's 100.
  *Built on gl-node's main, not tagged yet* (gl-node session,
  2026-12-16; its README, *Several changes as one batch*):
  `changeTransactions(changes)`, each change one of `edit`, `void`,
  `delete` or `restore`, an entry once; `transactionBatches`,
  `transactionBatch(id)`, `EntryChange.batchId` and
  `transactions(txids)`; and `undoBatch(batchId)`, built later the same
  day, which completes entry 016. What the UI has to allow for once
  it's in a release:
  - Refusals come in two steps: each change's own first, then, only once
    no single change is refused, one with no `place` for what the batch
    comes to (`BREAKS_BALANCE_ASSERTION`). So a batch corrected after
    the first answer can be refused again
  - A change that changes nothing is passed over: neither refused nor
    among the batch's changes. With all passed over, `batch` is null and
    `refused` is empty, which is "nothing to change", not a failure
  - `alreadyExisted` is true only when the changes sent are exactly what
    one earlier batch made
  - A delete in a batch has no `bankOutcome`, so *Undo* on a posted bank
    transaction stays on `deleteTransactions`
  - An undo is partial by design: an entry changed since the batch is
    left alone and listed in `refused` (`NOT_CURRENT`, no `place`, `txid`
    the entry's id, `currentTxid` null when it's deleted), and the rest
    is undone. So an answer can carry both a `batch` and refusals, and
    the UI says which entries stayed
  - If a change of the undo itself is refused
    (`BREAKS_BALANCE_ASSERTION`, `ACCOUNT_CLOSED`, `BANK_NOT_CONNECTED`),
    nothing is undone and `batch` is null
  - An undo is a batch too (`undoes`), so undoing it is the redo. After a
    redo the first batch has `undoneBy` null and `undoable` 0: *Undo* is
    offered from `undoable` and `canUndo`, never worked out in the
    browser, and to take the changes back again the UI undoes the redo
  - In an entry's history the undo of a void reads `RESTORED` and the
    undo of an edit `EDITED`; `EntryChange.undoesBatch` says an undo
    made it
  - `NO_SUCH_BATCH` for an id no record carries
- The cleared and reconciled flags, and reconciliation itself
- Overwriting the `.bean`, and restoring an old version
- Moving an account's opening date earlier (asked 2026-12-02): an account
  made in December can't take a bank transaction of September
  (`ACCOUNT_NOT_OPEN`), and nothing moves its `open` date
  (`updateAccount` changes metadata only; a name can't be opened twice).
  Wanted: a way to move it earlier when nothing in the books would change
  meaning (no entry, balance assertion or close on the account is
  affected), e.g. `reopenAccount(name, date)`. New income and expense
  accounts now open on January 1, 1970 (`docs/parity/chart-of-accounts.md`),
  so this is for accounts already made.
  *Decided and built (gl-node session, 2026-12-02; 011 unit 3c, a135d30;
  not yet in a release):* `openAccountEarlier(name: String!, date: Date!):
  Boolean!`, a WRITE field listed in `me { allowedFields }`. It writes a
  second `open` of the account dated `date`, with the currencies of its
  first; nothing already written changes, and `accounts { openedOn }`
  returns the new date. The account's `ui-` keys stay; its `entered-by`
  names whoever called it. Refusals, none of which writes anything:
  `OPEN_NOT_EARLIER` (`date` on or after the current opening: already
  open early enough, not a failure), `NO_SUCH_ACCOUNT`,
  `INVALID_ACCOUNT_NAME`, `CLOSED_BEFORE_OPENED` (a close dated before
  the opening: the user needs another account), `DATE_OUT_OF_RANGE`,
  `RESOURCE_LIMIT_EXCEEDED`. `openAccount` is unchanged
  (`ACCOUNT_ALREADY_OPEN`). The UI builds on it once it's in a release.
  *Shipped in 0.8.0* (the maintainer amended the commits: a135d30 is now
  part of `f1f562e`, the tag's commit), as built. A booking needs both
  accounts open on the transaction's date: the category, and the ledger
  account the bank account is mapped to (gl-node session, 2026-12-04)

## Blocked: needs an endpoint

In the order the UI would like them (2026-12-06). Each item keeps its
number, so earlier notes still point at it; one that has shipped says so.

0.10.0 shipped 23, 15 and 24, and the Profit and Loss by project or payee
(*Shipped in 0.10.0*). Adding entries from a file and importing a
QuickBooks Online chart of accounts, once planned for it, aren't in it
(the chart import is item 29 now).
0.9.0 shipped 12 and 7, 22, 4 and the `.bean` download
(*Shipped in 0.9.0*). 0.8.0 shipped 21 and 20 (*Shipped in 0.8.0*), and changed `/health`: without a key it
answers `{"status":"ok","version":"…"}` on every node, loopback
included (a node can leave the version out, `http.healthShowsVersion:
false`); with a valid key, everything (heads, peers, version, and new
`startAt` and `finishedAt`). Nothing changes for the UI: the app's own
`/health` call (`src/lib/companies/node-endpoint.ts`, telling a node
that's up from one that isn't) and the test harness only check that it
answers, and Node status reads the node's health through GraphQL.

- **20. A timed-out read's 408 can't be read by a browser.** 0.7.0 ends
  a read past `http.requestTimeoutSeconds` with HTTP 408, and the UI was
  to say so in its own words, without an immediate *Try again* (the
  work runs on). But `serve_hardened` wraps the whole router in
  `TimeoutLayer` (`crates/gl-node/src/http_server.rs`), outside the
  router's `CorsLayer` (`crates/gl-node/src/main.rs`), so the 408 goes
  out without `Access-Control-Allow-Origin`. Checked on a release build
  of `v0.7.0` (2026-12-02): an ordinary answer to an `Origin` the node
  allows carries the header; the timeout's answer is `408 Request
  Timeout`, `content-length: 0`, and nothing else. The browser blocks
  it, `fetch` fails as it does when the node is down, and the screen
  says the node couldn't be reached, offering *Try again*: the retry
  0.7.0 asks clients not to make. Wanted: the 408 with the same CORS
  headers as any other answer (the timeout inside the CORS layer, or
  the CORS layer also outside it), and a body saying what happened
  (`{"errors":[{"message":…,"extensions":{"code":"REQUEST_TIMEOUT"}}]}`)
  would help. Until then the UI can't tell a timed-out read from an
  unreachable node, so no 408 message is built.
  *Planned (gl-node session, 2026-12-02), the unit after 21:* the 408
  carries the same CORS headers as any other answer, with the body
  `{"errors":[{"message":…,"extensions":{"code":"REQUEST_TIMEOUT"}}]}`.
  *Built (gl-node session, 2026-12-02; aaeb76c, not yet in a release):*
  the answer is now **504**, not 408 (browsers silently resend a request
  answered 408, a POST included, and never a 504), with the CORS headers
  and that body. The work may still be running and a write may still
  land, so on `REQUEST_TIMEOUT` the UI re-reads before offering a retry
  and never retries by itself. It builds its timeout message on that
  code once it's in a release (the part of step 18 still waiting).
  *Shipped in 0.8.0* (`aaeb76c`), as built: the body's message is *the
  request ran past the node's request timeout (http.requestTimeoutSeconds);
  its work may still be running and a write may still land, so look
  before trying again, and do not retry at once*; no `Retry-After`. The
  request log writes it as `status=504`, naming the key holder.
- **21. Restart can leave a company stopped.** Seen in the UI's tests on
  a release build of `v0.7.0` (2026-12-02; a 0.6.0 debug build fails the
  same test, its log not kept): `restartLedger` on a company with its own
  P2P port (`addLedger(newMeshPorts:)`) stops it, starts it again, and at
  times the start fails, `failed to boot P2P — this ledger is not served
  (p2p.enabled is true) error=Failed to bind sockets`, so the answer is
  `START_FAILED` and the company stays *Not served* until something
  restarts it again. The whole restart took 348 ms, all of it under the
  node's admin lock, so no other company of the node took the port: the
  stopped company's endpoint seems not to have let go of its UDP socket
  yet. The Restart test failed in 4 of 18 full test runs (the node's log
  was kept for one, which shows this), with the machine busy (`next dev`
  compiling beside the tests); not in 5 runs without it. `acceptLedger`
  restarts the company too, and a Join-and-Accept test failed in one of
  those runs, perhaps the same way. The UI shows the node's refusal and the row's
  *Not served*, as it should. Wanted: a restart that waits for the old
  endpoint's sockets to close (or retries the bind briefly) before it
  gives up.
  *Confirmed (gl-node session, 2026-12-02), the next node unit:* a node
  bug, seen in their own release run too (`START_FAILED` restarting a
  company after `ledger accept`): the new endpoint binds before the old
  one has released its UDP socket. The fix waits for the old endpoint to
  close and retries the bind briefly before refusing, for
  `restartLedger`, `acceptLedger` and `ledger accept`. Until then a
  second `restartLedger` brings the company back (gl-node session).
  *Shipped in 0.8.0* (`812b555`): a company on a fixed `p2p.listenPort`
  waits up to 5 s for its old endpoint to let go of the port before
  binding, for `restartLedger`, `acceptLedger` and `ledger accept`; a
  port another program holds still fails with `START_FAILED`.
- **12 and 7. Several periods from one read of the books.** *Compare to*'s
  *Change ($)* and *Change (%)* take one report from another, and *Display
  columns by* shows a column per week, month, quarter or year. Aliased
  fields in one request each take their own `ledger.read()`, so two
  answers can come from different states of the books and are never
  mixed (`docs/plan.md`, *Report totals*); and only about seven fit in a
  request. *Ruled (gl-node session, 2026-11-30):* the node will serve
  `incomeStatement(periods:)` and `balanceSheet(dates:)` from one read, a
  unit after 0.6.0; until then the UI may subtract figures from one
  response, with the decimal library and never JavaScript numbers: the
  change columns are built (step 13). Still wanted: the periods unit, for
  a column per period in one field. *Next:* after 21 and 20 (gl-node
  session, 2026-12-02).
  *Shipped in 0.9.0*, as built (gl-node session, 2026-12-06; unit 12): `input PeriodInput { from: Date!, to:
  Date! }` (both days included); `incomeStatements(periods:
  [PeriodInput!]!): [IncomeStatement!]!` and `balanceSheets(dates:
  [Date!]!): [BalanceSheet!]!`. Each element is what `incomeStatement` or
  `balanceSheet(at)` answers for it, digit for digit (the balance sheet's
  fiscal-year split included), in the order asked; duplicates and
  overlapping periods are fine, and a *Total* column is one more period.
  Every column comes from one read of the books, which closes the risk
  above. At most 120 periods or dates a call (`TOO_MANY_PERIODS`, refused
  before anything is read). Each field weighs half a request: two of them
  (with `cashFlowStatements`) and nothing heavy beside them, so one field
  a screen. A read key may ask. A period whose `from` is after its `to`
  answers an empty statement, as `incomeStatement` does.
  `incomeStatement` and `balanceSheet` are unchanged.
- **4. Splitting a bank transaction.** The old *Split* posts one bank line
  against several accounts with their own amounts and memos.
  `ClassifyInput` takes one account. Wanted: `ClassifyInput` with lines
  (`account`, `amount`, `narration`, and 0.6.0's line `metadata`) that
  must add up to the bank amount. *Shipped in 0.9.0* (gl-node session,
  2026-12-07; unit 4b): `ClassifyInput` takes `lines: [SplitLineInput!]`
  in place of `account`, exactly one of the two; `SplitLineInput {
  account, amount, metadata }`. Amounts are in the bank's sign, as the
  inbox shows them (money out negative), and add up exactly to the bank
  amount. 1 to 100 lines, none zero or on the bank's own account; a line
  may have the opposite sign, and an account may appear twice. A split
  that breaks these rules gets `INVALID_INPUT` and books nothing. A line
  has no narration of its own: its memo is metadata (`ui-memo`).
  `BankBooking.notOpen: [AccountOpening!]!` (`account`, `openedOn`) comes
  with it, for one-account bookings too: with `ACCOUNT_NOT_OPEN`, every
  account not open on the transaction's date, the bank's own first. With
  an `openedOn`, `openAccountEarlier`; with null (never opened),
  `openAccount`; then the booking again. Other refusals keep their codes
  and leave it empty. *Used* since 2026-12-07 (plan step 23).
- **15. Where each peer is.** `Peer { id }` only, so Node status can't say
  which server a peer is (asked by the maintainer, 2026-11-29). Wanted:
  the web address of its API when it serves one (a node could advertise
  its own public URL to the mesh), the name an operator gave it, and when
  it was last heard from. *Planned (gl-node session, 2026-12-06):* for
  0.10.0. *Shipped in 0.10.0:* `meshPeers` on a company's endpoint, any
  key, each `MeshPeer` with `id`, `name` and `webAddress` (what this
  server's operator set; null until then), `addresses` (an admin's key or
  the operator's only), `connected` (within three sync intervals) and
  `lastHeardFrom`; `setPeerDetails(name, nodeId, peerName, webAddress)` on
  the node endpoint sets the two, no restart. `peers` is unchanged.
  *Used* since 2026-12-15 (plan step 39). Naming from the web needs the
  node endpoint reachable: where it's closed, as the installer leaves it,
  the screen can't name a server, and gl-node has no command for it. The
  `default` company's names are set in its config file only.
- **22. The statement of cash flows.** A new report, QuickBooks' (the old
  app had none). *Shipped in 0.9.0*, as built (gl-node session,
  2026-12-06; unit 12b):
  `cashFlowStatements(periods: [PeriodInput!]!): [CashFlowStatement!]!`,
  each with `from`, `to`, `netIncome` (the income statement's `net`),
  `operating`, `investing`, `financing` and `cash` (a row per account,
  `[AccountBalance!]!`) with `operatingTotal` (net income and the
  operating rows), `investingTotal`, `financingTotal`, `netChange` (the
  cash rows'), `cashAtStart` (the end of the day before `from`),
  `cashAtEnd`, and `exact`. Indirect method: a non-cash row is the cash
  its change brought in, minus its change; in one currency the three
  totals add up to `netChange` exactly. Laid out as the Profit and Loss:
  each section lists its accounts, then its total. A balance sheet
  account's section is the first of these that knows it: its
  **`ui-cash-flow`** key (`cash`, `operating`, `investing`, `financing`;
  new, set with `updateAccount`); its **`ui-type`**, by QuickBooks' rule
  (`bank`: cash; `accounts-receivable`, `other-current-asset`,
  `credit-card`, `accounts-payable`, `other-current-liability`:
  operating; `fixed-asset`, `other-asset`: investing;
  `long-term-liability`, `equity`: financing); the Plaid kind of the
  bank account mapped to it on that node (depository: cash; credit:
  operating; loan: financing; investment or brokerage: investing; one
  mapped from two kinds skips this); its root (Equity: financing; Assets
  and Liabilities: operating). A value a rule doesn't know goes to the
  next. **gl-node reads two of the UI's keys, `ui-type` (its values as in
  `src/lib/accounts/account-types.ts`, all ten balance sheet types
  checked against the rule above, 2026-12-06) and `ui-cash-flow`: neither
  the keys nor `ui-type`'s values are renamed without telling the gl-node
  session.** Refusals: `TOO_MANY_PERIODS` (over 120), `INVALID_PERIOD`
  (a `from` after its `to`); the same weight as 12's fields. Limits: one
  currency (a conversion, or postings at a cost or price, may not add
  up); bank mappings are each server's own, so two servers can sort a
  mapped account with no `ui-type` differently; a closing entry booked to
  a real `Equity:Retained-Earnings` or `Equity:Net-Income` shows as
  financing (`ui-cash-flow: operating` on it fixes that). The
  screen's checklist, with a way to set an account's `ui-cash-flow`, is
  `docs/parity/cash-flows.md` (2026-12-08).
- **23. Editing and deleting a transaction** (entry 014's first part;
  asked by the maintainer, 2026-12-07, to come ahead of more reports). To
  the person it's an edit or a delete, as in QuickBooks; in the books, a
  reversal, plus a replacement for an edit, seen only in the history.
  Wanted: edit and delete calls, the reversal and its replacement one
  atomic change; one id for an entry's whole life (bank bookings have no
  `ui-id`); `journal`, `journalPage`, `register` and the bank feed's
  entries giving only the current version unless asked for all, totals and
  running balances too; the reversal on the date of the version it
  reverses; an entry's versions on request, with who and when; a change
  made from an old version refused, and two nodes' changes settled the
  same way everywhere. For a bank transaction: an edit keeps it posted
  (the bank's own line can't change), and a delete or *Undo* puts it back
  in the inbox, its `^plaid-` link no longer `ALREADY_BOOKED`. Void, a
  batch with one undo, cleared marks and reconciliation come later.
  *Proposed for 0.10.0 (gl-node session, 2026-12-08; openledger-v2 entry
  014):* `editTransaction` (the whole entry, not a patch),
  `deleteTransactions` (100 a call, `excludeFromInbox`), `entryHistory`,
  `deletedEntries` and `Transaction.entryId`. It fits the screens. *Our
  comments, the same day:* a line's `@@` price and its cost's date don't
  survive being read and sent back; a transaction deleted and posted again
  while another server edits it would count twice; an edited entry should
  keep its place in its day; each delete should say where its bank
  transaction went; the bank's line needs marking; a deleted entry
  shouldn't stop its account from closing. The screens' checklist is
  `docs/parity/editing.md`. *Wanted for it (2026-12-08):* with
  `BREAKS_BALANCE_ASSERTION`, the assertion's account and date as fields
  (beside the code, and on `TransactionDeletion`), not only in the
  message, so the screen can say it in its own words.
  *Taken into 0.10.0 (gl-node session, 2026-12-11; unit 4c, before the
  tag; the names are planned, and the schema at the tag is final):*
  `assertionAccount` and `assertionDate` in `editTransaction`'s error
  extensions and on `TransactionDeletion`, the message as it is;
  `Posting.totalPrice: Boolean!`, true on a `@@` line (keep such a line
  exactly as it is; to change its amount or price, delete the entry and
  enter it again); `RegisterRow.bankChange`, `journal` and
  `journalPage(bankChanged: true)`, and `bankInbox { bankChanged }`, all
  null or 0 without banks. The schema's text will match the README: a
  bank-feed entry can be edited if it keeps the bank line
  (`BANK_LINE_CHANGED` otherwise), and only a reversal is `NOT_EDITABLE`.
  *Shipped in 0.10.0*, as planned, with `Transaction.bankChange` (what the
  bank did to a booked transaction: `CHANGED` or `REMOVED`) and
  `bankOutcome`'s `REMOVED_BY_BANK`. Not in it: voiding, restoring a
  deleted entry, and several changes with one undo. *Used:* all of
  `docs/parity/editing.md` (built 2026-12-13 to 2026-12-15).
- **24. The `.bean` download names no operating currency** (the
  maintainer, 2026-12-08, opening it in Fava: *No operating currency
  specified*). gl-node keeps no Beancount `option` lines, so the file has
  none. Wanted at its top: `option "operating_currency"`, one for each
  currency the income and expense accounts use, the most used first; and
  `option "title"`, the Company name, or its ID. The UI saves the file as
  it's sent, so it isn't added there. *Shipped in 0.10.0*, as asked;
  books with no income or expenses yet take their open accounts'
  currencies. Nothing changes in the UI.
- **25. A person's screen settings, outside the ledger** (the maintainer,
  2026-12-08, for Home: saved in the browser and on the server, with no
  record in the ledger file). `writeRecord` is the only place 0.9.0 has,
  and it writes to the ledger. Wanted, in the store (015): a small value
  per person and company, read and replaced by that person with any key, a
  read key included, and synced between the company's servers. Until then
  Home keeps its settings in the browser (`docs/parity/home.md`).
  **Recorded for 015, not 0.10.0** (gl-node session, 2026-12-08); the
  exact GraphQL comes to us to comment on before it's built. What the UI
  proposes on its three open points:
  - Read keys: the exception covers only the key holder's own value,
    which never touches the books. If it's refused, a read key's settings
    stay in the browser.
  - The operator key needs none: its settings stay in the browser.
  - The latest save: a count kept with the value, one higher at each save.
    The higher count wins, and any fixed rule settles a tie. Clocks don't
    matter, and the worst case is a screen choice made again.
- **26. When a transaction was entered** (the maintainer, 2026-12-13). The
  transaction's window lists its history (`docs/parity/editing.md`, part
  1): each edit, delete and posting again has its time (`EntryChange.at`),
  but the first line, *Entered by Ana*, has none, since `Transaction` has
  who entered it (`enteredBy`, `enteredByName`) and not when. Wanted:
  `Transaction.enteredAt: String`, RFC 3339 in UTC by the clock of the
  server that first wrote the entry, as `EntryChange.at` is; the same on
  every server once synced, so carried with the signed record; and not
  part of the txid. Set by every write that makes an entry's first
  version: `appendTransaction`, and `classifyBankTransactions` (a split
  too). Null for an entry written before it, or typed into the `.bean`.
  The UI then shows the time on the *Entered by* line as on the others,
  and nothing for a null. *Designed and built for 0.11.0, not tagged yet*
  (gl-node session, 2026-12-15; its unit 26), with two changes agreed: the
  time is part of the txid, and an edited entry carries the edit's time
  (the first version's is in `entryHistory`). Null for an entry from before
  0.11.0, typed into the `.bean` or imported by `syncBank`. With
  `enteredAt` set and no `enteredBy`, it's the operator's: the UI will show
  *Entered by Operator* with the time (the maintainer, 2026-12-15); with
  neither, *Entered* as now; with `enteredBy` and no time (an admin ran
  `syncBank`, or an entry from before 0.11.0), the name alone. gl-node
  confirmed all three (2026-12-15). To build once it's in a tagged release.

- **27. One payee's entries** (2026-12-15, for By Payee). Clicking a
  payee's amount lists its transactions, but `journal` and `register` can't
  be filtered by payee, so the screen reads every entry of the accounts
  behind the figure and keeps the payee's: right, but slow for a payee
  with a few entries on a busy account. Not blocked. Wanted: a `payee`
  argument on `journalPage` and `registerPage`, as written, with a way to
  ask for the entries that have none (`groupedIncomeStatement`'s null
  group), and its `total`.

- **28. A register row's other lines** (2026-12-16, for Projects). The
  register's rows are to name their project, as the Posted tab's do, but
  `RegisterRow` has only its own line's keys (`lineMetadata`), and a
  project is on the entry's other lines: the expense, not the bank
  account. Of those the row has the accounts alone (`otherAccounts`).
  Wanted: `RegisterRow.otherLines: [Posting!]!`, the entry's lines on
  other accounts than the row's, in the entry's order, with their
  `account`, `amount` and `metadata` as on `Transaction.postings`;
  `otherAccounts` stays as it is. The UI works the project out as
  everywhere else (a line's own `ui-dim-project`, else the entry's, an
  empty own value none). It asks for it on pages of 100 rows only. From
  0.11.0 `transactions(txids)` could give the same, 100 entries at once,
  but as a second request after every page of the register.
  *Proposed as asked (gl-node session, 2026-12-16), for 0.11.0, not
  built yet:* the `Posting` type of `Transaction.postings`; a second line
  on the row's own account is left out, as `otherAccounts` leaves it out;
  a voided entry's other lines are at zero. Worked out only when asked
  for. With `account`, `amount` and `metadata` it adds 8 fields, so a
  page of 100 rows still weighs the least a page can, 512. The shape
  suits the UI. *Built as proposed (2026-12-17), not tagged:* on
  `register` and `registerPage`, with `cost`, `price`, `totalPrice` and
  `bankLine` too. A page whose rows' other lines come to more than 100,000
  is refused (`TOO_MANY_LINES`). An entry has at most 1,000 lines, so the
  register's pages of 100 rows always fit; Profit and Loss Detail asks for
  longer pages and doesn't need the field.

- **29. Importing a QuickBooks Online chart of accounts.** *Built on
  gl-node's main, not tagged yet* (gl-node session, 2026-12-16; 011 unit
  27; its README, *Open Many Accounts in One Call*):
  `openAccounts(accounts)`, a write key, each as `openAccount` takes one,
  with `entries` written only if this call opens it. The answer has
  `opened`, `entries`, `skipped { place name closed }` and `refused
  { place name entry code message }`. The maintainer decided, as that
  session reports it: the web app reads the CSV (the node has no parser),
  and opening balances are optional and off by default, since a company
  that later imports its transactions would count the money twice. What
  the UI has to allow for once it's in a release:
  - There is no undo, so a preview of what will be opened, skipped and
    refused comes before anything is sent
  - At most 500 accounts and 500 entries in a call, all or none. A longer
    chart takes several calls, so a later one can be refused with the
    earlier ones opened; the same file again skips those
  - An account the books have, closed or not, is skipped with its
    entries: the result says how many, and names the closed ones, which
    stay closed
  - Two names can come to one after the UI's clean-up (*R&D* and *R D*
    are both `R-D`): gl-node refuses a name twice in a call
    (`INVALID_INPUT`), so the preview finds them first
  - gl-node keeps names that differ only in case as two accounts; the UI
    doesn't allow that for a new account (`accountNameProblem`), so the
    preview checks it against the file and the books

- **30. Importing transactions from files.** *Being built for 0.11.0*
  (gl-node session, 2026-12-16; openledger-v2 entry 017, its `plan.md` has
  the API). The maintainer decided there: a `.bean`, read by the node;
  QuickBooks' *Journal* and *Transaction List* exports and bank statements
  (CSV, OFX), read by the web app; the first two wait in a review list
  until approved, a statement's rows go to Pending, with or without Plaid.
  Built so far, not tagged: `changeTransactions` takes `add`, and
  `BatchOutcome` has `passedOver` (unit 1, `a63181a`); the review list
  with `.bean` files (unit 2, `27b0939`, below). The UI's comments on the
  draft were all taken (2026-12-16; the plan's *What the UI session said*):
  - *In parts,* since a request is at most 2 MiB: `beginImport(name,
    source)`, `addToImport(id, part, text | entries)`, `finishImport(id)`;
    50,000 entries or 32 MiB in all, dropped after a day unfinished
  - *`finishImport`* answers `{ import, refused, refusedTotal,
    alreadyExisted }`: no import with any refusal, at most 100 listed, a
    `.bean`'s with their line; the same file again while its import waits
    answers that import
  - *The list:* `entries(state: WAITING | APPROVED | SKIPPED, limit,
    offset)` with the state's total; a skipped one has the txid the books
    have. `approveImport` with no places takes the first 2,000 by date and
    says how many still wait; the import lists its batches, the latest
    first, and an entry waits again once what it wrote is deleted
  - *Pending without Plaid:* `itemId` and `accountId` become nullable, a
    **breaking change** for Bank transactions, which counts, asks and keys
    its cards by them; the inbox calls take a ledger account; the manual
    bank accounts are listed; nothing is refused `PLAID_NOT_ENABLED` on a
    server that only takes files, and a field says whether Plaid is on,
    which the screen now tells from that refusal
  - *Posted:* `journalPage(fromBank: true)` in place of the `plaid-` link
    prefix; a file's entry follows the bank entry's rules
  - *Statements:* rows alike are counted copy for copy; an upload has an
    id, and `removeStatementUpload(id)` takes its waiting rows out; at most
    5,000 rows a call, money out negative; `possibleDuplicate` on the
    feed's rows too, with the txid or transaction it looks like
  - *Answered in the plan:* parts are joined exactly as sent, with lines
    and places counted over the whole file; a part sent again replaces
    itself; no accounts beside an import's entries

  *Unit 2 as built* (2026-12-16; its README, *Importing a Beancount
  file*), and what the UI has to allow for:
  - `approveImport` answers `{ batchId entered refused import }`, not the
    batch: `transactionBatch(batchId)` has the rest. `batchId` is null when
    nothing was written. An approval is at most 2,000 entries, so a long
    file is several batches, each undone on its own
  - After any refusal the import is gone: the UI keeps the file and sends it
    again from `beginImport`. `finishImport` again, after a lost answer, is
    safe (`alreadyExisted`)
  - 10 imports being sent and 50 in the list (`INVALID_INPUT`). One wholly
    approved still counts among the 50, so the list needs a *Remove*
    (`discardImport` with no entries; what was approved stays in the books).
    *Cancel* while sending calls it too
  - A node's own `.bean` is refused with its line; the message says to send
    the clean download
  - Balance assertions, prices, notes, closes, `event` records and the rest
    are left out and counted (`leftOut`): the review says so. A project's
    name is an `event`, so lines keep their `ui-dim-project` while the new
    books have no such project, and the UI shows its id
  - An entry dated before its account opened in the books refuses the file
    (`ACCOUNT_NOT_OPEN`). The chart import opens everything on January 1,
    1970, so this meets accounts opened by hand
  - An indented line after a blank line is a `PARSE_ERROR` with its line

  *Asked back (2026-12-16) and built (2026-12-17, not tagged):*
  - `ImportOutcome` has `notOpen { account openedOn firstDate }` and
    `notOpenTotal`: each account in the way once, by name, over the whole
    file, the first 500. The UI offers to open them in time and sends the
    file again: `openAccountEarlier(name, firstDate)` with an `openedOn`,
    `openAccount(name, firstDate)` without one. A null `openedOn` can also
    be a misspelt name in the file, so the person sees those apart and
    chooses. An account opened this way doesn't take the currencies of the
    file's own later `open`. Empty for a file that couldn't be read
  - A `plaid-` link in a file is left off, and `leftOut` counts them as
    `bank-link` (a `bankfile-` link too, since unit 5b): the entry is a
    plain one on every server, so it deletes and undoes plainly. It
    isn't in the Posted tab, which lists by that link. The review words
    the count for a person (*bank links*)
  - After a start-over that kept the banks, Pending has the bank's history
    again, and an import of the old books doesn't take it off: booking a row
    there would count it twice. `possibleDuplicate` on the feed's rows
    (above) is to mark them, since it compares with the books' entries;
    until gl-node's unit 5 has it, nothing does

  *Unit 3 as built* (2026-12-17, not tagged; its README, *Entries the app
  read: QuickBooks Online's exports*):
  - `beginImport` takes `quickbooks-journal` and `quickbooks-transactions`;
    `addToImport(id, part, text, entries)` takes their parts as `entries:
    [TransactionInput!]`, at most 5,000 a part. The request is still at
    most 2 MiB, so the UI cuts parts by size as well as by count
  - A part is checked on the way in: one bad entry refuses the whole part,
    `INVALID_INPUT` (`INVALID_FLAG` for a flag), with the entry's `place`
    in that part in the error's extensions. The UI reads it to name the
    row of the export, and nothing of the part is kept
  - From `finishImport` on it is unit 2's list: an entry has a `place` and
    no `line`, `notOpen` says which accounts to open, entries the books
    have are skipped. No accounts come with the entries: the chart import
    comes first
  - What comes back differs from what was sent in two ways: tags and links
    sorted, and a payee with no narration has an empty one. The review
    shows what comes back
  - The same rows sent as both exports are two imports; the second's
    entries are skipped once the first's are approved

  *Unit 4 as built* (2026-12-17, not tagged; its README, *Bank feed*).
  **Breaking**, and to be followed in the move to 0.11.0:
  - *Whether Plaid is on:* `me { bankFeed }`. `connectedBanks`,
    `bankInbox` and `ignoredBankTransactions` answer empty without it, and
    `allowedFields` lists them, and `classifyBankTransactions`,
    `ignoreBankTransactions` and `restoreBankTransactions`, on every
    server, by role. The UI tells such a server by `connectedBanks` missing
    from `allowedFields` (`allowed-pages.ts`) and by the refusal
    (`isPlaidOff` in `banking-screen.tsx`). Left so, *Bank transactions*
    would show in the menu on every server and ask to connect a bank where
    none can be. Both have to read `bankFeed`: the page stays hidden
    without it until statements can be uploaded (unit 5), then says that
    this server doesn't hold the company's bank connections
  - `bankFeed` is a new field of `me`, which sign-in asks: a 0.10.0 node
    refuses a query that names it. *Decided (2026-12-17):* the UI needs
    0.11.0. gl-node has no version field, so sign-in tells an older node
    by that refusal (the unknown `bankFeed`) and says "This node needs
    gl-node 0.11.0 or later."
  - *Nullable:* `InboxEntry.itemId` and `accountId`,
    `InboxAccountCount.itemId` and `accountId`, `IgnoredEntry.itemId`. A
    feed's row still has them; only rows of unit 5 won't
  - *By ledger account:* `bankInbox(ledgerAccount:)`,
    `ignoredBankTransactions(ledgerAccount:)` and `waitingByAccount
    { ledgerAccount }` (null: not mapped). The counts are narrowed by
    `itemId` only. Two bank accounts can be mapped to one ledger account,
    so the cards stay one per bank account, and add up by ledger account
    only for rows with no ids
  - *From the bank:* `journalPage(fromBank: true)`, on `journal` too, in
    place of `linkPrefix: "plaid-"` in `bank-inbox.graphql` (Posted) and
    `delete-several.graphql` (which ticked entries are the bank's)
  - Left for unit 5: manual bank accounts, a row's source, the uploads.
    *Confirmed (2026-12-17):* a count with null ids always has its
    `ledgerAccount`, so a manual account's card is keyed by it

  *Unit 5, in three commits:* 5a statement rows in Pending, 5b booking
  them, 5c the possible-duplicate flag. *5a, built (`3a22c57`; its README,
  *Bank statements*):*
  - `uploadBankStatement(ledgerAccount, name, rows, uploadId, part)`, a
    write key, for an account open now: at most 5,000 rows a call, each
    `{ date amount currency description payee bankId }`, money out
    negative; a longer statement goes on with the `uploadId` the first
    call answered. The UI always gives `part`: a call sent again under its
    number takes nothing, and without one a retry doubles the rows
  - Skipped: a row the account's statements have already, by `bankId`, or
    with none the same date, amount, currency, description and payee, copy
    for copy; two alike in one statement are two payments. The same
    statement once as OFX and once as CSV is two sets of rows
  - `InboxEntry.source` (`FEED`, `FILE`) and `uploadId`; a statement's row
    has its `ledgerAccount` and no ids or bank name. `itemId` or
    `accountId` given leaves statements' rows out
  - `statementUploads(ledgerAccount)`, a write key, latest first, each with
    who sent it and how many of its rows wait. A ledger account with an
    upload is a manual bank account. `removeStatementUpload(id)` answers
    how many rows left: only those no other upload has, so it can be 0
  - Kept on the server it was sent to, as the bank inbox is
  - Refusals: `NO_SUCH_UPLOAD`, `ACCOUNT_NOT_OPEN`, `BANK_INBOX_FULL`,
    `INVALID_INPUT` naming the row. Ignore and restore work as on a
    feed's row
  - *Asked (2026-12-17), built in 5b:* `source` on `bankInbox` and
    `ignoredBankTransactions`. A ledger account mapped to a bank can have
    statements too (history from before the bank was connected), and
    `bankInbox(ledgerAccount:)` then pages both kinds together, so a
    manual account's card can't page its own rows

  *5b, built (`b7199e4`):*
  - Booking: `classifyBankTransactions` takes a statement row's
    `transactionId` as a feed's, to one account or split lines. The
    entry's first line is the row's ledger account, its link
    `bankfile-<transactionId>`; booked again, `ALREADY_BOOKED`. It needs
    no bank connected (`BANK_NOT_CONNECTED` is the feed's alone)
  - The entry is the bank's: in `journalPage(fromBank: true)`, its first
    line `bankLine: true`, voiding `NOT_VOIDABLE`, an edit of its date,
    link or bank line `BANK_LINE_CHANGED`. The UI tells a bank entry by
    `bankLine`, so its edit locks and delete question take it as they are
  - Deleted: `IN_INBOX` (back in Pending) or `EXCLUDED` (with
    `excludeFromInbox`) on the server the statement was sent to;
    `WAITING_FOR_BANK_SERVER` on another, which puts nothing back, and the
    server that has the row puts it back when its rows are next read. A
    row back after its upload was taken out has `uploadId: null`.
    Restored, the entry's row leaves Pending again. For a `bankfile-`
    entry the UI's "once your bank's server syncs" should name the server
    the statement was sent to instead
  - `source: InboxSource` on `bankInbox` and `ignoredBankTransactions`,
    as asked: with `ledgerAccount`, the page and `total` are that
    account's statement rows alone. `waitingByAccount` counts both kinds
    whatever `source` says
  - `leftOut`'s kind is `bank-link` now (it was `plaid-link`), for
    `plaid-` and `bankfile-` links left off
  - Every server of a company should run 0.11.0 before anyone books from
    a statement: 0.10.0 takes such an entry for a plain one, voids it and
    lets its bank line change (gl-node's OPERATIONS)
  - *Noted back (2026-12-17):* the schema's `WAITING_FOR_BANK_SERVER`
    says the row goes back "if its upload is still there"; as built, and
    in the README, it goes back whether or not an upload still has it.
    Corrected in 5c

  *5c, built (`189f729`):*
  - `InboxEntry.possibleDuplicate { txid transactionId }`, null when the
    row looks like nothing: the same ledger account, date and amount.
    `txid` is an entry in the books with a line on the row's account
    (entered by hand, imported, booked from the other kind of row, or a
    transfer booked from the other account's row); `transactionId` is
    another waiting row of the other kind. Both can be set; one of each
    at most, the first in the journal's order
  - Not marked: a row alike the bank line of an entry booked from its own
    kind, or another row of its own kind (as many payments). Two real
    payments alike, one typed and one waiting, are marked: a person judges
  - On `bankInbox`'s rows only; always null among the ignored. Nothing is
    done to a marked row: it is booked or ignored as before
  - Worked out when the page is read, by reading the books over the days
    it spans, and only when the field is selected. `@skip` doesn't spare
    that read, so the UI asks for it in the Pending page's own query and
    nowhere else
  - Covers the start-over case: an import of the old books leaves the bank
    links off, so each fetched row is marked with the imported entry
  - No count of them on `uploadBankStatement`'s answer

  *Unit 6, as previewed (2026-12-17, not committed yet): no API change.*
  - Wider: a statement's row is also marked with an entry booked from a
    statement's row this server doesn't have. The same statement uploaded
    on two servers shows the mark on the second once the first books it
  - Measured: `finishImport` of 50,000 entries about 1 s, `approveImport`
    about 0.1 s for each 2,000, `classifyBankTransactions` about 0.9 s
    for 200 rows (each entry written to disk on its own). A page of
    Pending with the mark about 0.05 s
  - For the UI: *Post* sends 200 rows a call, and a selection can span
    pages, so posting several hundred takes seconds with only the buttons
    greyed. Say how far it has got (*Posting 200 of 600…*), and do the
    same in the import's approval, which sends 2,000 a call

Later units, already in gl-node's plan:

| Need | Screens waiting | Unit |
|---|---|---|
| Corrections | Editing and deleting transactions; Bank transactions' Undo on posted rows; chart of accounts' Edit, Make inactive by correction | 014 (item 23; editing and deleting shipped in 0.10.0, voiding and restoring later) |
| Store: vendors, customers, products, attachments | Bank transactions' From/To picker, Product/Service, attachments; the More apps flyout | 015 |
| Bank rules and suggestions | Bank transactions' Create rule and category suggestions | 011 bank feed |

## Shipped in 0.11.0

Tagged `v0.11.0` on `76edb17` and published with its binaries (gl-node
session, 2026-12-17). Everything read against gl-node's working tree is in
it as built, each described at its item above: restoring, voiding,
`changeTransactions` with `add`, `undoBatch` and the batches (016,
under *Needs a decision*); `enteredAt` and `RegisterRow.otherLines`
(28); `openAccounts` and the imports through the review list, the bank
statements, `source` and `possibleDuplicate` (30). New on the node
endpoint, not in the UI's plan yet: starting a company over and its
archives (015: `startLedgerOver`, `ledgerArchives`,
`restoreLedgerArchive`, `deleteLedgerArchive`, `ledgerArchiveFile`).

- **Breaking:** `InboxEntry.itemId` and `accountId`,
  `InboxAccountCount.itemId` and `accountId`, and `IgnoredEntry.itemId`
  are nullable. A server without the company's bank connections answers
  an empty `connectedBanks`, `bankInbox` and `ignoredBankTransactions`
  where it answered `PLAID_NOT_ENABLED`; `me { bankFeed }` tells the two
  kinds of server apart (item 30, unit 4)
- **Limits to build to:** an import holds at most 50,000 entries, 32 MiB
  and 1,000 parts, a part at most 5,000 entries; `approveImport` without
  places takes the first 2,000 waiting; `uploadBankStatement` at most
  5,000 rows a call; booking and ignoring at most 200 rows a call
- **Every server of a company runs 0.11.0** before anyone restores,
  voids, batches, undoes or books from a statement. The UI needs 0.11.0
  (item 30, unit 4)

Not used yet: the UI moves to it first, then builds on it.

## Shipped in 0.10.0

Tagged `v0.10.0` on `72030a7` and published with its binaries (gl-node
session, 2026-12-13). It carries 23 (editing and deleting, with the bank's
changes), 15 (`meshPeers`, `setPeerDetails`) and 24 (the download's
`option` lines), each described at its item above, and
`groupedIncomeStatement`: the Profit and Loss by a metadata key
(`ui-dim-project`) or by payee, each group's income, expenses and net,
the lines with no value last, and the `total` (`TOO_MANY_GROUPS` past
1,000 values), weighed like `incomeStatements`.

- **Breaking, not for the UI:** `__typename` under an alias, a name over
  128 bytes, and query text over 256 KiB are refused. The UI's queries
  send none of these.
- **Every server of a company runs 0.10.0** before anyone edits or deletes
  an entry: 0.9.0 shows a correction as entries of their own.

The client is generated from the schema at the tag, with no change to
what was used; editing part 1 is built on it (`docs/plan.md`, step 30).
Used since: the rest of editing, and `groupedIncomeStatement` by payee
(`docs/plan.md`, steps 30 and 38), and `meshPeers` with `setPeerDetails`
(step 39). Not used yet: `groupedIncomeStatement` by project, in step 40,
part 3. Projects themselves are `ui-dimension-value` records (part 1).

## Shipped in 0.9.0

Tagged `v0.9.0` on `a81295e` and published with its binaries (gl-node
session, 2026-12-07). It carries 12 and 7 (`incomeStatements`,
`balanceSheets`), 22 (`cashFlowStatements`), 4 (a split's `lines`, and
`notOpen`), each described at its item above, and a download of the books.
`node-schema.graphql` is unchanged, and nothing used from 0.8.0 breaks.

- **A request holds at most two** of `incomeStatements`, `balanceSheets`
  and `cashFlowStatements`, with nothing heavy beside them.
- **The books as a Beancount file:** `GET /ledgers/<name>/ledger.bean`
  with `X-Api-Key`, any key the company accepts, read keys included. A
  plain link can't send the key, so the UI uses `fetch` and a blob, and
  names the file itself (`<name>.bean`: a cross-origin page can't read
  `Content-Disposition`). The default company's is
  `/ledgers/default/ledger.bean`; the installer's proxy doesn't forward
  `/ledger.bean`. It's a clean copy for accountants and Beancount tools,
  not a backup. Its checklist: `docs/parity/export-data.md`.

All of it is in use (`docs/plan.md`, steps 21, 23, 25 and 26). The UI's client is generated from the schema at the tag (step 20).

## Shipped in 0.8.0

Tagged `v0.8.0` on `f1f562e` and published with its binaries (gl-node
session, 2026-12-04). It carries 3c (`openAccountEarlier`, *Needs a
decision* above), 20 (the 504, `aaeb76c`) and 21 (the restart, `812b555`).
`openAccountEarlier` is the only change to `docs/api/schema.graphql`;
`node-schema.graphql` is unchanged. `/health` changed for monitors (above,
*The node's next units*), and a new setting, `http.healthShowsVersion`
(on by default), leaves the version out. Nothing else changed. The UI's
client is generated from the schema at the tag, and its tests run on a
release build of it (`docs/plan.md`, step 19).

## Shipped in 0.7.0

Tagged `v0.7.0` on `afad5b7` and published with its binaries and
installer; on the nodes (gl-node session, 2026-12-02). It carries 13, 14,
1, 5, 2, 18, 19 (with `periodBalance`), 3 and 16; each item below names
the commit on openledger-v2's main that built it. The UI's client is
generated from the schema at the tag, its tests run on a release build
of it, and the speed budgets are measured on that build (`docs/plan.md`,
step 18). The first release build had stopped at its security audit (an
advisory against curve25519-dalek, whose flawed AVX-512 path isn't
compiled into gl-node's builds); the release moved it to 5.1.0, with no
API change.

**A behaviour change in 0.7.0** (gl-node session, 2026-12-02): the
request timeout (`http.requestTimeoutSeconds`, 30 s by default) ends a
long read on time with HTTP 408, where 0.6.0 could answer late. The
node's work runs on to its end after the 408, so a timed-out heavy read
isn't retried straight away: it's paged (`registerPage`, `journalPage`
with `total`) or asked for a smaller range. Step 18 was to give a 408 its
own message and no immediate *Try again*, but a browser can't read the
408 (item 20). The 10,000-entry test company's year should fit within 30 s on a
release build; measured on 0.7.0.

- **13. A newest-first journal, and its count.** `journal` still lists
  oldest first and says nothing of how many entries match, so the
  Transactions list (newest first, as QuickBooks) loads its whole date
  range in pages before it shows the first row, and can't say *1 - 100 of
  N*. 0.6.0's `register` is newest first, but for one account, and has no
  count either. Wanted: `journal(…, newestFirst: true)`, and a count for
  the same filters on `journal` and `register` (or a page type carrying
  `total`). Until then the list's default range is the last 12 months.
  *Done (`55f2cc1`):* `journal(newestFirst: true)`, and `journalPage`
  and `registerPage`, answering `{ entries total }` and `{ rows total }`
  from one read; `journal` now lists in the shared order (check the
  Transactions list's order against it when the release lands).
  *Built in the UI (2026-12-02):* the Transactions list pages from
  `journalPage(newestFirst: true)` with its total, in gl-node's own order;
  the register's pager from `registerPage`'s total.
- **14. Compressed answers.** gl-node sends GraphQL answers as plain JSON
  (no `CompressionLayer` in `gl-node`'s tower stack). The Transactions
  list's default range on the 10,000-entry test company is 1.27 MB; gzip
  or brotli, which every browser asks for, makes it about ten times
  smaller. 0.6.0's register and the P&L detail built from it (one
  `register` per account) add more answers of that size. Wanted:
  compression of GraphQL answers above a size.
  *Done (`9b6a6b3`):* answers of 1 KiB or more come gzip- or
  brotli-compressed to a client that asks.
- **1. Ignored bank transactions, listed and restored.** The Excluded tab
  lists what was excluded and *Undo* puts one back in the inbox. There is
  `ignoreBankTransactions` but no query for ignored items and no way back.
  Wanted: `ignoredBankTransactions(itemId, first, offset)` and
  `restoreBankTransactions(transactionIds)`. Until then the tab is left
  out.
  *Done (`6ea3feb`):* `ignoredBankTransactions(itemId, accountId,
  first, offset)` and `restoreBankTransactions(transactionIds)`; *Undo*
  hidden or disabled where the transaction is null (`NO_DETAILS`) or the
  bank is disconnected (`BANK_NOT_CONNECTED`). *Built in the UI
  (2026-12-02):* the Excluded tab and its *Undo*.
- **5. The bank feed's entries of an account.** The Posted tab lists what
  was booked from the feed for one account. `journal(link:)` (0.6.0)
  matches one link exactly, and each booked bank transaction has its own
  `^plaid-…` link, so the tab still pages `journal(account)` oldest first
  and picks the rows by link in the browser. Wanted: either `register`'s
  `where` matching the bank feed's entries (a metadata key the feed
  writes on what it books, such as the Plaid transaction id), or
  `journal(linkPrefix: "plaid-")`; with `register`, the tab would also be
  newest first.
  *Done (`eb674e5`):* `journalPage(account: <mapped account>,
  linkPrefix: "plaid-", newestFirst: true)`; imports carry flag `!`,
  bookings flag `*`. *Built in the UI (2026-12-02):* the Posted tab reads
  only the feed's entries.
- **2. The inbox by bank account.** The account cards and picker show each
  account's waiting count, and the table one account's transactions.
  `bankInbox` filters by bank (`itemId`), not by account. Wanted: an
  `accountId` argument, and the count per account (or `total` per account
  in one call).
  *Done (the commit after `eb674e5`):* `bankInbox(accountId:)` for
  one account's table, and `waitingByAccount { itemId accountId waiting }`
  for the cards in the same answer; an account missing from the counts has
  0 waiting. *Built in the UI (2026-12-02):* the counts from
  `waitingByAccount`; past the first page, only the selected account's
  pages are asked for.

- **3. The bank's own balance.** Each account card shows *Bank: $x* beside
  *Posted: $y*. Plaid returns balances; gl-node doesn't pass them on.
  Wanted: `BankAccount.currentBalance` (and when it was read).
  *Done (`dc63d84`):* `connectedBanks { accounts { currentBalance {
  number currency } availableBalance { number currency } balanceReadAt
  balanceUpdatedAt } }`. `currentBalance` is in the ledger's sign (a
  card's or loan's negative, as its liability account; 0 paid off), so it
  compares directly with the posted balance; `availableBalance` is what can
  be spent or drawn (a card's unused credit, positive), often null. The
  node asks Plaid nothing new for these: they come from Plaid's answers at
  connect, `refreshBankAccounts` and sync or fetch pages (a sync page only
  lists accounts with transactions on it, and Plaid's figures may be
  cached), so the card shows `balanceReadAt` and offers *Refresh*
  (`refreshBankAccounts`, admin). All four are null until Plaid has sent
  one. *Built in the UI (2026-12-02):* *Bank: $x* on the cards, when it
  was read on hover; no refresh on the card (the maintainer: *Update* and
  the ▾'s *Refresh* bring new balances).
- **19. P&L Detail in one request.** P&L Detail (step 16) lists every
  line of the income and expense accounts. `register` takes one exact
  account and is weighed like `journal`, so one aliased `register` per
  account doesn't fit one request past a handful of accounts. *Planned
  (gl-node session, 2026-12-01), after item 18:* `register(account:
  "Income", subaccounts: true)`, and `registerPage` alike: every line on
  the account and the accounts under it, each row with its account and a
  running balance within that account, sorted by account and then in the
  shared order, with `total`; two aliased calls, Income and Expenses,
  cover the report. Step 16's checklist is written for that shape and
  built once it ships (`docs/parity/pl-detail.md`). *Asked of the plan
  (2026-12-01):* lines oldest first within each account
  (`oldestFirst: true` with `subaccounts: true`); a running balance that
  starts at zero on `from`, since a P&L Detail's *Balance* is the period's
  (`balance` counts from the account's first entry); each row's
  `account`, `otherAccounts`, `entryMetadata`, `flag` and `exact`; how
  many rows one call returns and its weight with these fields, so a year
  on the 10,000-entry test company fits one request, with `total` on
  `registerPage` for the rest.
  *Done (`9045b66`), answering those (gl-node session, 2026-12-01):*
  `register(account, subaccounts: true)` and `registerPage` alike;
  `oldestFirst: true` works with it. Rows are grouped by account in tree
  order (by name, part by part, so each account's sub-accounts follow it
  before its next sibling), oldest first within each. Every row has
  `account`, and `otherAccounts`, `entryMetadata`, `lineMetadata`, `flag`
  and `exact`, as on the register; `balance` and `otherAccounts` are the
  row's own account's. A page holds 10,000 rows at most and weighs
  `max(512, limit ÷ 100 × (the row selection's weight + 1))` (a scalar 1,
  an object 1 plus its fields; `total` and `rows` 1 each); a request
  weighs 4,096 at most and is refused whole past it. Beside
  `incomeStatement` (512), the two registers share 3,584: with
  `periodBalance` the multiplier is about 24, so about 7,400 lines per
  root in one request; past that, page with `total`. *On main
  (`701b161`, 2026-12-02), the last unit before 0.7.0:*
  `RegisterRow.periodBalance`,
  the account's running sum from `from`: zero just before it, so the
  period's first row carries its own amount, per currency and sorted;
  `where` and the order don't change it; without `from` it equals
  `balance`, which keeps its meaning; with `subaccounts`, each account has
  its own; `exact` covers both figures. A currency with no line since
  `from` isn't listed in it: a row can have `balance` [EUR, GBP, USD] and
  `periodBalance` [EUR, USD], so the two are paired by currency, never by
  position. Step 16 is built on `periodBalance`. *Built (2026-12-03,
  `docs/parity/pl-detail.md`):* the UI's row selection weighs 20, so the
  first request asks for 8,500 lines a root (accepted on 0.7.0); the
  10,000-entry company's all dates take one more request, for Income.
- **18. One heavy request holds up every other.** Seen in the UI's tests
  (2026-12-01, on a 0.6.0 debug build, node log kept): a `journal` of a
  year on the 10,000-entry test company took 8,208 ms, and a small request
  to *another* company, sent 0.1 s after it started, was only handled when
  it ended (then 13 ms). While one company's large report or list runs,
  the node answers nothing else, for anyone. A release build is faster,
  but the queueing stays. Wanted: heavy reads not holding the node (off
  the async runtime, or handled concurrently), so one person's report
  doesn't stall every company on the server. Until then the UI's tests
  that wait 5 seconds can fail when a 10,000-entry test runs beside them,
  so those run on their own, after the others (`large-books`,
  `playwright.config.ts`). *Planned (gl-node session, 2026-12-01):* the
  next unit: first a test that reproduces it (one company's long read,
  another company's small request alongside), then heavy reads off the
  async workers; in 0.7.0 (gl-node session, 2026-12-01).
  *Done (`775d600`, with item 2):* one long request no longer holds up the
  others (gl-node session, 2026-12-02). Seen in the UI's tests on a
  release build of `v0.7.0` (2026-12-02): the 10,000-entry year reads in
  0.7 s (8.2 s on 0.6.0's debug build), and run beside the others, the
  `@large-books` tests passed every time. The `large-books` project stays
  (the maintainer, 2026-12-02): beside them, the load still pushed other
  tests' 5-second waits over in 5 of 9 runs.

- **16. `me` lists `fireSandboxWebhook` where it can't work.** On a node
  with Plaid in sandbox and no `plaid.webhookUrl`, `allowedFields` listed
  `fireSandboxWebhook`, but Plaid refuses it: `SANDBOX_WEBHOOK_INVALID`.
  *Shipped in 0.7.0:* `me` leaves it out without a webhook URL, and the
  mutation refuses it with `PLAID_NO_WEBHOOK_URL`. Bank Transactions'
  stopgap (the item only where `updateBankWebhooks` was listed too) is
  dropped.

## Shipped in 0.6.0

On ledger-node-a, -b and -rogueone (node session, 2026-11-30); built on
from step 12 (`docs/plan.md`, *Order of work*). 0.6.0 is commit
`dee54ce`, tagged `v0.6.0` as a record only: no release files are
published for it (gl-node session, 2026-12-02). The UI checks its
operations against that commit's schema and runs its tests on a debug
build of it until 0.7.0 is out; the speed budgets are measured on 0.7.0's
release build from then on.

- `me` and the company label (unit 2): `me` (`ledger`, `label`,
  `fiscalYearStart`, `role`, `userId`, `name`, `expires`,
  `allowedFields`), `setLabel` (drops spaces at either end),
  `addLedger(…, label)`, `LedgerInfo.label`. `allowedFields` leaves out
  `updateBankWebhooks` where the server has no webhook URL.
- (11) The trial balance per currency: `debits`, `credits`,
  `totalDebits`, `totalCredits`; the one-figure fields are deprecated.
  Built on in step 13.
- Account metadata (unit 3): `openAccount(…, metadata)`,
  `updateAccount(name, metadata)`, `accounts { metadata }`; `ui-` keys
  only, the account's UUID in `ui-id`.
- Entry and line metadata (unit 4) on `TransactionInput`, `PostingInput`,
  `Transaction` and `Posting`; a `ui-id` per entry makes a retry
  `alreadyExisted`; `journal(link:)`.
- The UI's own records (unit 5): `writeRecord`, `records(type)`, and the
  dimension conventions (`ui-dimension`, `ui-dimension-value`,
  `ui-dim-<name>` on entries and lines).
- The register (unit 6): `register(account, from, to, where, oldestFirst,
  limit, offset)`, newest first, each row with the account's balance per
  currency; row id `<ui-id or txid>:<line>`.
- P&L Detail (unit 7): no endpoint of its own; `incomeStatement` plus one
  `register(account, from, to)` per income and expense account. Too many
  for one request past a handful of accounts: item 19.
- (10) The fiscal year: `setFiscalYearStart("MM-DD")` (admin); with a start
  set, `balanceSheet.equity` shows `Equity:Retained-Earnings` and
  `Equity:Net-Income` for this year. Built on in step 13.
- (9) Rate limits: 120 a minute per key per company; 60 per address for
  requests without a valid key; past either, 429 `RATE_LIMITED`.
- (8) CORS preflights kept two hours (`Access-Control-Max-Age`).
- The node endpoint through the installer's HTTPS, off unless the operator
  turns it on; the Companies screen finds out for itself.
- (17) A sandbox bank gets the ledger's webhook URL: `connectSandboxBank`
  passes it (gl-node session, 2026-12-01). Checked on a `dee54ce` build
  (2026-12-01): with `plaid.webhookUrl` set, a bank connected with
  `connectSandboxBank` answered its first `fireSandboxWebhook` with `true`.
  The refusal seen on 2026-11-30 came from an older build. Plaid's sandbox
  accepts an address nobody serves, so the UI's tests can set one.

Answered before 0.6.0, kept for reference: **(6) a ledger created ready for
people's keys**: `addLedger(name, newMeshPorts: "4433-4532")`, then
`grantAccess` on `/ledgers/<new>/graphql` with the same operator key
(openledger-v2 session, 2026-11-24).

Until an item lands, its part of the UI stays out (no stubs) or uses the
slower fallback named above (openledger-v2 session, 2026-11-24).
