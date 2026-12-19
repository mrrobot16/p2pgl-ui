# Plan: the OpenLedger web UI on gl-node

Status: draft, 2026-11-24, for the maintainer's review before any code.

The decisions behind this app are in openledger-v2's
`docs/build-log/011-web-ui-on-gl-node/` (intent.md decisions 4, 7, 10, 11, 12
and 13 above all). This file is this repo's own plan: how the app is built,
in what order, and what it waits for.

## What it is

A new web app, written from scratch, with the old app's features and its
UI/UX unchanged, so that someone who used the old app would not notice the
backend changed. The old app (`.do_not_commit_ignore/newgl-ui`, read-only)
is the reference for every screen: its layout, copy, colours, themes, font
stack and icons. The product's name is **newGL** (maintainer, 2026-11-25;
the old app said *New GL*). The backend is gl-node's GraphQL API; this repo
never edits openledger-v2.

## Architecture

- **Next.js static export** (`output: "export"`), no server routes, no
  middleware; deployed on Vercel later. Every page is a client page.
- **The browser calls gl-node directly:** `https://<node>/ledgers/<name>/graphql`
  for a company's books, `https://<node>/node/graphql` with the operator key
  only to create a company. Each request sends `X-Api-Key`.
- **A typed client generated from the two schema files.** graphql-codegen
  reads `docs/api/schema.graphql` and `docs/api/node-schema.graphql` from
  openledger-v2 (path set in one place, `codegen.ts`) and our `.graphql`
  operation files, and writes typed operations (as strings, so no GraphQL
  library ships to the browser). The generated files are committed: a
  build, on Vercel too, never needs openledger-v2. One small `fetch`
  wrapper sends them (`src/lib/gl-node/client.ts`). No Apollo, no urql.
- **Companies live in `sessionStorage`:** each one is a node URL, a ledger
  name, a key and a display label. The picker switches between them.
  Switching is a hard boundary: the page reloads, so nothing fetched for the
  previous company survives. The operator key is used for one create, or
  held in memory while the Companies screen is open, and never stored.
- **Sign-in is pasting a key.** The sign-in screen sits behind one interface
  (`signIn(company) → session`), so entry 013's email and password can
  replace the form without touching the screens behind it.
- **Nothing on screen is a stub.** A screen, button, column or menu item
  appears only once gl-node has the query behind it. Where the old app shows
  a placeholder (a disabled button, a "isn't available yet" toast), we leave
  it out too. Areas that aren't backed stay out of the navigation.
- **Money is exact.** gl-node sends amounts as decimal strings. They are
  never turned into JavaScript numbers. Sums the screen makes itself (parent
  account rollups, section subtotals) use a decimal library, and formatting
  works on the string.
- **Report totals are added up from one answer** (gl-node session,
  2026-11-27, checked in `crates/ledger/src/read_model.rs`). The node gives
  `totalDebit` and `totalCredit` on the trial balance and `net` on the
  income statement; every other total (Total for Assets, Liabilities,
  Equity, Liabilities and Equity, Income, Expenses, and parent accounts) is
  the UI's exact sum of rows, under these rules:
  - A row is one account's own postings only: a parent's row doesn't
    include its children, and an account with no postings in the range has
    no row. A parent's subtotal is its own row (if any) plus every row
    under it; a parent with no row is a heading the UI draws.
  - Rows carry their stored sign: Assets and Expenses positive; Income,
    Liabilities and Equity (`Equity:Net-Income` included) negative. Add up
    first, then flip the sign for display only.
  - `net` is −(sum of income + sum of expenses). Net Income on screen is
    always the node's `net`, never a sum the UI made.
  - Each currency is added up on its own, with no conversion. A
    transaction that changes currency (a price or cost) leaves the
    per-currency sums uneven, so no "out of balance" warning is ever built
    from assets + liabilities + equity, and none from the trial balance's
    `totalDebit` and `totalCredit`. Those differ only through a
    conversion, a rounded figure (`exact: false`), or dust: the node adds
    an entry's amounts as 28-digit decimals, so an entry holding 1000 and
    0.0000000000000000000000000001 can be admitted unbalanced by that
    dust while the answer says `exact: true`. They never differ because
    an entry was typed wrong (gl-node session, 2026-11-27).
  - When an answer says `exact: false`, its rows show without any totals:
    a rounded row is the exact figure rounded once, so a sum of rows could
    be off.
  - Every total comes from a single answer; figures from two requests are
    never mixed, since the books may change between them. A report column
    is one answer, so its totals come from that column's report. Figures
    from one response may be subtracted (*Compare to*'s change columns),
    with the decimal library, never JavaScript numbers (gl-node session,
    2026-11-30), until the node serves several periods from one read.
- **Accounts get their categories later.** The old screens group accounts by
  13 QuickBooks-style categories. gl-node will carry them as account
  metadata (011 unit 3). Until then, an account's section comes from its
  Beancount root (`Assets`, `Liabilities`, `Equity`, `Income`, `Expenses`),
  and anything that needs the finer category waits.

## Stack

| Piece | Choice | Why |
|---|---|---|
| Framework | Next.js 16, React 19, TypeScript | The old app's versions |
| Package manager, scripts and test runner | Bun: `bun install`, `bun run`, `bun test`, `bunx`; never npm, yarn, pnpm or npx; lockfile `bun.lock`. Enforced: other installers and launchers are refused (CLAUDE.md, Tooling). Next itself runs on Node, launched by Bun (the Bun runtime was measured slower and less reliable) | Decided |
| Styling | Tailwind CSS 3.4, CSS variables for tokens | The old app's version, so its tokens and overrides carry over as they are |
| Icons | lucide-react | The old app's |
| Themes | next-themes, `class` attribute | The old app's mechanism |
| GraphQL | `@graphql-codegen/cli` with `typescript`, `typescript-operations` and `typed-document-node` | Typed operations over plain `fetch` |
| Decimals | `big.js` | Small and exact; enough for adding and comparing amounts |
| End-to-end tests | Playwright | Decided |
| Lint | ESLint with Next's config, plus `id-length` (minimum 2), a rule against one-letter generic type parameters, and `no-restricted-imports` (no `./` or `../`) | The code-style rules |

## Layout of the repo

```
src/app/                    routes (static export)
src/components/ui/          buttons, inputs, selects, modals, tables, toasts
src/components/layout/      app shell, side rail, top header, flyouts, page header
src/components/<area>/      each area's screens
src/graphql/ledger/         operations against a ledger's endpoint (.graphql)
src/graphql/node/           operations against the node endpoint (.graphql)
src/graphql/generated/      codegen output (generated, not edited by hand)
src/lib/companies/          the company list, the active company, switching
src/lib/gl-node/            the fetch wrapper and error handling
src/lib/money/              decimal sums and formatting
src/styles/                 tokens (light and dark) and shell rules
tests/e2e/                  Playwright flows and the gl-node harness
docs/parity/<area>.md       what the old screen does, ticked as it is built
docs/api-gaps.md            what the UI needs and gl-node lacks
```

Imports are absolute (`@/…`) everywhere.

## Errors from gl-node

One place turns gl-node's answers into what the screen shows:

- **HTTP 401** (unknown key, or a ledger name the node does not serve):
  the company's key is refused. The app goes to the sign-in screen for that
  company, with its node and ledger filled in.
- **A GraphQL error coded `FORBIDDEN`:** the key's role is too low. The
  action shows the old app's error toast with a plain message.
- **Network failure** (node down, CORS refused, a plain-HTTP node from an
  HTTPS page): "Can't reach <node>". With a hint to check the node's
  `cors.allowedOrigins` when the browser reports a CORS failure.
- **HTTP 429** (`RATE_LIMITED`, 60 GraphQL requests a minute per address,
  counted separately for each company and for the node endpoint):
  "Too many requests, try again in a moment"; back off, never poll fast.
- **`PLAID_NOT_ENABLED`:** this server doesn't hold the company's bank
  feed (Plaid is set per company per server). Until `me` hides the bank
  screens there, it reads: *This server doesn't hold this company's bank
  feed.*
- **With the operator key only:** HTTP 404 `NO_SUCH_LEDGER` (no company by
  that name) and HTTP 503 `LEDGER_NOT_SERVED` (the company exists but failed
  to start), each with its own plain message.
- **Other GraphQL errors:** shown with the error's message, as the old app
  shows its API's messages.

## The key's role

Since step 12a, `me`'s `allowedFields` decides what shows: a page whose
first request the key may not run is left out of the navigation, and its
address says *Your key can't open this page.* (the bank page says *Bank
connections aren't set up on this node.*, as only the node leaves those
fields out); a button whose mutation isn't listed isn't shown. A refusal
that still comes (a role changed since `me` was asked) says "Your key
can't do this", or the screen's own words, where it happens. Before 0.6.0
every screen showed and `FORBIDDEN` said so where it happened.

## `me` (gl-node unit 2, shipped in 0.6.0; built in step 12)

`me: Me!` answers any key: `ledger`, `label`, `role` (`READ`, `WRITE`,
`ADMIN`, `OPERATOR`), `userId` and `name` (none for the operator key),
`expires`, and `allowedFields`. Answered by the gl-node session on
2026-11-25:

- **Fetched once per company per tab:** at sign-in (in place of `health`)
  and on switching, and kept. At sign-in it goes alone. Later it may share
  a screen's first request, but only with fields `allowedFields` lists:
  the role check covers the whole request before anything runs, so one
  unlisted field makes the whole request `FORBIDDEN`, `me` included.
- **`allowedFields` decides what shows:** anything not listed is hidden.
  It lists bare root field names, unique across queries and mutations (a
  gl-node test keeps them so). It leaves out what the role forbids, and
  also what this server's settings refuse:
  - the bank fields appear only on the server that holds the company's
    bank feed (Plaid is set per company per server; the others answer
    `PLAID_NOT_ENABLED`), so the same key can see the bank screens on one
    server and not another;
  - the sandbox tools appear only where that Plaid is in sandbox (never
    decided from the UI's own environment);
  - on a local node with auth off, the people fields are left out.

  A listed field can still fail on its arguments or on Plaid itself (a
  bank needing a new login), so those errors are still handled.
- **`label`** is the company's display name, a record in its books (the
  latest wins on every server). The picker and report headers show it,
  or the name as typed until one is set. `setLabel` (admin or operator;
  1 to 100 characters) sits in Settings, *Company name*; `addLedger(…,
  label)` lets create company ask for a business name first.
- **`name`** fills the account menu and the avatar's initials;
  *Operator* for the operator key.
- **`expires`** is the last day the key works, in UTC: it stops at 00:00
  UTC the next day. The account menu says *works until Dec 31*, and may
  add the local time of that 00:00 UTC.

## Navigation in the first stage

The rail keeps the old order and look, showing only what is backed:

| Old rail item | First stage |
|---|---|
| Logo, Home | Hidden at first; since step 28 (2026-12-08) Home is the first item, and the logo and `/` open it |
| Reports | Shown: Standard Reports with Trial Balance, Balance Sheet, Profit and Loss |
| Accounting | Shown: Bank Transactions, Chart of Accounts |
| Expenses, Sales, More apps | Hidden: nothing in them is backed |
| Settings | Hidden: AI, Billing, Organization and Ledger are not backed |

## Order of work

Each step starts with its parity checklist and ends with its unit tests and
Playwright flows passing against a local gl-node. I stop for review at the
end of each step, and commit only when the maintainer says so.

1. **Scaffold.** Next.js, TypeScript, Tailwind, bun, static export,
   codegen wired to the two schema files, ESLint with the code-style rules,
   `bun test`, Playwright with the gl-node harness. Proof: `next build`
   exports, lint and both test runners pass on an empty app.
2. **App shell and themes** (`docs/parity/app-shell.md`). Tokens and the
   light and dark themes ported from the old
   `src/styles/tailwind-overrides.css` and `globals.css`; the UI kit (button, input, select, modal, table, toast,
   skeleton, badge, card, checkbox); side rail, top header, flyouts, page
   header, the All apps sub menu.
3. **Companies and sign-in** (`docs/parity/companies.md`). Add, pick,
   switch, create with the operator key, sign out. The first page that
   proves the browser-to-node path: CORS, a key, one call.
3b. **Sign-in to the 0.5.0 contract** (`docs/parity/companies.md`). The
    operator key's 404 and 503 answers; "Your key can't do this" for
    `FORBIDDEN`; the Companies screen only when
    `/node/graphql` answers with GraphQL (a server set up by the installer
    keeps it unreachable on purpose), otherwise the hint `sudo openledger
    company add NAME`; the new person's key from creating a company shown
    once, with a copy button.
4. **Reports** (`docs/parity/reports.md`, read). Standard Reports index,
   Trial Balance, Balance Sheet, Profit and Loss (`trialBalance`,
   `balanceSheet`, `incomeStatement`).
5. **Chart of accounts** (`docs/parity/chart-of-accounts.md`). The list
   with balance sheet accounts' balances (`accounts`, `balanceSheet`, read),
   built first, read-only (the maintainer, 2026-11-28); opening and closing
   accounts (`openAccount`, `closeAccount`, write) follow as their own
   step.
6. **Transactions** (`docs/parity/transactions.md`). 6a, read: the list
   of a date range, newest first (`journal`, which lists oldest first with
   no count, so the range loads whole: `docs/api-gaps.md` item 13), and one
   transaction (`transaction`). 6b, write: the Journal Entry form
   (`appendTransaction`; at most 7 in one request). No editing, voiding or
   deleting: the ledger is signed and append-only, so a correction is a
   new, reversing entry (the maintainer, 2026-11-29).
7. **Bank transactions** (`docs/parity/bank-transactions.md`, write), built
   after step 8, so its inbox can be filled from the app (the maintainer,
   2026-11-29). The
   inbox (`bankInbox`), posting (`classifyBankTransactions`) and excluding
   (`ignoreBankTransactions`), the Update button.
8. **Banks** (`docs/parity/banks.md`, admin; built before step 7). Connected banks, Plaid Link
   (`createPlaidLinkToken`, `connectBank`), mapping accounts, refresh,
   fetch, sync, disconnect, webhooks. The sandbox tools
   (`connectSandboxBank`, `fireSandboxWebhook`, `resetSandboxLogin`) wait
   for `me`: only `allowedFields` can say a server's Plaid is in sandbox.
   Until `me` ships, a server without the company's bank feed answers
   `PLAID_NOT_ENABLED`, shown in plain words where it happens.
9. **People** (`docs/parity/people.md`, admin). `accessList`,
   `grantAccess` (the new key shown once, with a copy button and a line
   saying it can't be shown again), `revokeAccess`, `renameUser`.
10. **Node status** (`docs/parity/node-status.md`, read). `health`,
    `verify`, `peers`.
11. **Companies** (`docs/parity/companies-screen.md`, operator key, node
    endpoint). `ledgers`, `addLedger`, `removeLedger`, `restartLedger`,
    `inviteLedger`, `joinLedger`, `acceptLedger`; always in the settings
    menu, and where `/node/graphql` doesn't answer the page gives the
    server commands instead (the maintainer, 2026-11-29).

On gl-node 0.6.0 (on ledger-node-a, -b and -rogueone, 2026-11-30):

12. **`me` and the company label**, in two steps (the maintainer,
    2026-11-30). 12a, **`me`** (`docs/parity/me.md`): sign-in and
    switching ask `me` in place of `health`; the account menu's name,
    initials and key expiry; what `allowedFields` leaves out is hidden
    (navigation, buttons, the sandbox tools and webhooks on Banks); your
    own row on Manage users. 12b, **the label**: the company picker and
    report headers; Settings › Company, a *Company info* card with *Name*
    and *Edit* (`setLabel`, as QuickBooks' Settings › Company); Create
    company and Add company ask *Company name* (the label, free text) and
    fill *Company ID* (the ledger name) from it, editable; the Companies
    screen shows the label.
13. **Reports on 0.6.0** (`docs/parity/reports.md`). The trial balance per
    currency (`debits`, `credits`, `totalDebits`, `totalCredits`); the
    fiscal year start (`setFiscalYearStart`, admin) and the Balance
    Sheet's Retained Earnings beside Net Income; *Compare to*'s *Change
    ($)* and *Change (%)*, from the two answers of one response (ruled
    2026-11-30).
14. **Accounts** (`docs/parity/chart-of-accounts.md`, write). New account
    with its type and detail type as `ui-` metadata (`openAccount`, the
    account's UUID in `ui-id`), editing them (`updateAccount`), closing
    (`closeAccount`); the Account type and Detail type columns and the
    type filter; opening an account from the bank accounts panel.
15. **The register** (`register`). Chart of accounts' *View register*,
    Bank transactions' *Go to bank register*.
16. **P&L Detail** (`docs/parity/pl-detail.md`). Chart of accounts' *Run
    report* for income and expense accounts. Moved to gl-node 0.7.0: one
    request of `incomeStatement` and `register(…, subaccounts: true)` for
    Income and Expenses, the *Balance* from `periodBalance`.
17. **Entry metadata.** A `ui-id` on every entry the UI writes (a retry is
    `alreadyExisted`), and the drill-down's *Ref #*.

On gl-node 0.7.0 (`docs/api-gaps.md`, *Shipped in 0.7.0*), out on
2026-12-02:

18. **Moving to 0.7.0.** A release gl-node built from the `v0.7.0` tag;
    the client regenerated from its schema; every check and test on it,
    the speed budgets measured on the release build; item 16's stopgap
    dropped; the `large-books` project back in `app` if item 18 holds.
    *Done (2026-12-02), on a release build of `afad5b7`:* the schema at
    the tag changed nothing in the generated client and every operation
    validates against it; lint, typecheck, unit tests, build and budget
    pass; the 154 end-to-end tests pass, the 10,000-entry year in 703 ms
    (8.2 s on 0.6.0's debug build); every screen shows its content within
    0.9 s, LCP within 0.6 s, CLS at most 0.015, one gl-node request each;
    *Send <bank> a test update* follows `me` alone. The `large-books`
    project stays (the maintainer, 2026-12-02): run beside the others, the
    heavy tests passed every time, but the load pushed other tests'
    5-second waits over in 5 of 9 runs. Those runs also found a report bug, fixed: while
    new columns loaded, the Balance Sheet and Profit and Loss showed the
    last answer under the new headings (`docs/parity/reports.md`); and
    four tests that read rows without waiting for them now wait. One
    test still failed in 4 of 18 full runs: a company's Restart
    that gl-node can't start again (`docs/api-gaps.md` item 21). A
    timed-out read (HTTP 408, 0.7.0's request timeout) was to get its own
    message and no immediate *Try again*: **waiting:** the 408 reaches the
    browser without CORS headers, so it can't be told from an unreachable
    node (`docs/api-gaps.md` item 20; planned by gl-node after item 21,
    with a `REQUEST_TIMEOUT` code the message is built on). Then the
    0.7.0 screens, in the maintainer's order (2026-12-02): Bank
    Transactions (items 1, 5, 2, 3), then the Transactions list (13), then
    P&L Detail (step 16). *Bank Transactions built (2026-12-02,
    `docs/parity/bank-transactions.md`):* counts per account, Posted from
    the feed's entries, the Excluded tab with *Undo*, the bank's balance on
    the cards. With it, the generated client became one module per
    `.graphql` file, so a page ships only its own operations (every page
    1.5 to 2.4 KB lighter; Bank transactions 249.2 KB). *The Transactions
    list built (2026-12-02, `docs/parity/transactions.md`):* pages of 100
    from gl-node with its total, the filter over the whole range; the
    register's pager with the total (`docs/parity/register.md`).
    *P&L Detail built (2026-12-03, `docs/parity/pl-detail.md`):*
    QuickBooks' one table, every line of the period from one request
    (8,500 lines a root, 7,300 since step 27), the rest paged until `total`; *Run report* on
    the chart.

On gl-node 0.8.0 (`docs/api-gaps.md`, *Shipped in 0.8.0*), out on
2026-12-04:

19. **Moving to 0.8.0.** A release gl-node built from the `v0.8.0` tag
    (`f1f562e`); the client regenerated from its schema; every check and
    test on it. *Done (2026-12-04):* the schema's one change,
    `openAccountEarlier`, is used by no operation yet, so the generated
    client didn't change; lint, typecheck, the 313 unit tests, build and
    budget pass; the app's 139 end-to-end tests passed in three of four
    runs. In the other run three report drill-downs failed (that run's
    reasons weren't kept); the same tests, run four times over, were
    refused by gl-node's limit of 60 requests a minute for the small test
    company (*Too many requests*), which is the likely cause. The
    large-books tests and the speed budgets pass. The kit project waits
    for port 3000. Then the two items waiting on it: opening an account
    earlier from the bank inbox (`docs/parity/bank-transactions.md`), and
    the timed-out read's message (`docs/api-gaps.md` item 20).
    *Both built (2026-12-04).* The shared *Try again* button made
    Turbopack cut the app's shared chunk in two (it held the client and
    the shell; the split survived moving the button, so it's Turbopack's
    choice), about 1.8 KB more on every page. Bank transactions went over
    its 250 KB, so code it needs only after a click now loads on demand:
    the sandbox tools (`sandbox-tools.ts`), and posting and excluding,
    which load with the inbox now that *Update* is with the bank actions.
    Bank transactions 249.6 KB, the register 249.4 KB, P&L Detail 249.3
    KB: little room is left. The small seeded company's read key reached
    gl-node's limit of 60 requests a minute (counted per key) near the
    end of a full run, so P&L Detail's and the timeout's tests use keys
    of their own on it.

On gl-node 0.9.0 (`docs/api-gaps.md`, *Shipped in 0.9.0*), out on
2026-12-07:

20. **Moving to 0.9.0.** The published `v0.9.0` binary (`a81295e`, its
    checksum verified); the client regenerated from the tag's schema;
    every check and test on it. *Done (2026-12-07):* only the bank
    inbox's input types changed (a booking takes `account` or `lines`);
    lint, typecheck, the 338 unit tests, build and budget pass, and so do
    the app's 153 end-to-end tests and the 22 large-books and budget
    tests. The kit project wasn't run (port 3000's dev server was up). No
    screen uses 0.9.0's additions yet: each gets its checklist first.
21. **Every report column from one request** (`incomeStatements`,
    `balanceSheets`; `docs/parity/reports.md`, *Columns from one request*).
    *Built (2026-12-07):* up to 119 period columns and *Total*, and a note
    when a range needs more. Every node needs 0.9.0 before this is
    deployed: an older one refuses both reports.
22. **Wide reports** (`docs/parity/reports.md`, *Wide reports*). *Built
    (2026-12-07):* the two statements' card grows with its columns,
    *Account* and *Total* stay in place while the rest scrolls, and up to
    13 columns print on a landscape page.
23. **Splitting a bank transaction** (gl-node 0.9.0's `lines` and
    `notOpen`; `docs/parity/bank-transactions.md`, *Split*). *Built
    (2026-12-07):* the old app's window, with minus lines, what's left
    filled in, and a description per line (`ui-memo`). With dialogs over
    one another, Escape and Tab now reach only the one on top.
24. **Entering transactions in the register** (`docs/parity/register.md`,
    *Entering transactions*). *Built (2026-12-07):* *Add check* ▾ opens the
    old app's entry row: checks, deposits, expenses, transfers and card
    credits, split or not; *Type* shows in the register. The transaction
    window now loads when a row is opened, to keep the page in budget.
25. **The Statement of Cash Flows** (gl-node 0.9.0's
    `cashFlowStatements`; `docs/parity/cash-flows.md`). *Built
    (2026-12-08):* QuickBooks' layout with the Profit and Loss's filters;
    a figure opens its entries, and Net Income the Profit and Loss; *Cash
    flow section* in the account panels moves an account to another
    section.
26. **Downloading the books as a `.bean` file** (gl-node 0.9.0's
    `/ledgers/<name>/ledger.bean`; `docs/parity/export-data.md`). *Built
    (2026-12-08):* an *Export data* card in Settings › Company, for every
    key, with *Copy* and *Download*.
27. **QuickBooks' sections in the reports**, by account type
    (`docs/parity/report-sections.md`). *Built (2026-12-08):* the Balance
    Sheet's current, fixed and other assets and its liabilities' groups;
    Cost of Goods Sold, Other Income and Other Expenses on the Profit and
    Loss and P&L Detail. Accounts with no type stay where they were.
28. **Home** (`docs/parity/home.md`): the greeting, shortcuts, *Create
    actions* and *Business at a glance*, each part shown, hidden or moved
    with *Customize*. Built 2026-12-08.
29. **The chart of accounts by type** (`docs/parity/chart-of-accounts.md`,
    step 29): QuickBooks' flat list in type order, with sort arrows, bank
    balances and a filter by groups of types; a subaccount has its
    parent's type. Built 2026-12-08.
30. **Editing and deleting transactions** (`docs/parity/editing.md`), on
    gl-node 0.10.0, in five parts: the window's history and *Delete*,
    deleting one from the bank, with the move to 0.10.0; part 1b, the
    bank's changes to posted transactions; editing in the form; editing in
    the register; *Undo*, deleting several and the deleted list. Checklist
    decided 2026-12-08, with 0.10.0's later parts (the bank's changes,
    *posted again*, total prices) added 2026-12-11. gl-node 0.10.0 tagged
    2026-12-13 (72030a7). Part 1 built 2026-12-13; part 1b 2026-12-14;
    part 2 2026-12-14 (the Journal Entry page now loads its form after
    the page, new and edit alike: 248.0 to 238.0 KB); part 3 2026-12-14
    (the register's rows, to add and to edit, load as one chunk: 249.3 to
    248.6 KB); part 4 2026-12-15 (the register at 249.7 KB).
31. **Quick-add** (`docs/parity/bank-transactions.md`, *Quick-add*): the
    old app's *+ Expense* ▾ on Bank Transactions and the registers. On
    0.9.0, while step 30 waits. Built 2026-12-08.
32. **Expense on other current asset registers**
    (`docs/parity/register.md`, *The button*): prepaids, inventory and
    petty cash take an Expense, as QuickBooks' Expense may be paid from
    one; no Check or Deposit, and fixed and other assets keep Transfer.
    On 0.9.0. Built 2026-12-09.
33. **Reverse a journal entry** (`docs/parity/transactions.md`, *One
    transaction*): *Reverse* in the entry's window opens the Journal Entry
    form filled with the opposite entry, dated the first of the next
    month, for the person to save. Journal entries only, as QuickBooks; it
    stays beside 0.10.0's *Delete*. On 0.9.0. Built 2026-12-09.
34. **A reversal dated before its entry** (`docs/parity/transactions.md`,
    *One transaction*): a note under the date, in *Save and Reverse*'s
    dialog and in the form *Reverse* filled in; saving still works. On
    0.9.0. Built 2026-12-09.
35. **Jump to Last** (`docs/parity/chart-of-accounts.md`, *Breadcrumb
    row*): the green pill goes back to the account last opened, edited or
    created in this tab, for this company, clearing the filters that hide
    it. On 0.9.0. Built 2026-12-11.
36. **Names shown** (`docs/parity/chart-of-accounts.md`, *Names shown*):
    accounts show the name as typed, kept in `ui-name`, and *Edit account*
    can change it; the Beancount name never changes. Accounts without one
    show hyphens as spaces. On 0.9.0. Built 2026-12-12.
37. **Batch edit** (`docs/parity/chart-of-accounts.md`, *Batch edit*):
    the old app's *Batch edit* on the chart of accounts: every account row
    shown gets its name in a text box, checked together and saved with
    `updateAccount` (`ui-name`), one call per name changed. On 0.9.0.
    Built 2026-12-13.
38. **By Payee** (`docs/parity/by-payee.md`): the old app's *Income &
    Expenses by Payee*, on gl-node 0.10.0's `groupedIncomeStatement`, each
    payee opening to its accounts and its amount to its transactions.
    Built 2026-12-15.
39. **The peers** (`docs/parity/node-status.md`, *Peers*;
    `docs/parity/companies-screen.md`, *Name its servers*): *Node status*
    lists every server the company syncs with, by name, connected or not,
    when it was last heard from and its address, on gl-node 0.10.0's
    `meshPeers`; the operator names them in *Settings › Node › Companies*
    (`setPeerDetails`). Built 2026-12-15.
40. **Projects** (`docs/parity/projects.md`), in six parts: the Projects
    page; a project on a journal entry's lines; *Profit and Loss by
    Project*, with each project's figures on the page; in Bank
    transactions; in the register; on several transactions at once. On
    gl-node 0.10.0's `writeRecord`, `records` and
    `groupedIncomeStatement`. Parts 1 and 2 built 2026-12-15, parts 3, 4 and 5 2026-12-16;
    part 6 waits for gl-node 0.11.0's batches (the maintainer, 2026-12-16).
41. **Import accounts** (`docs/parity/import-accounts.md`): a QuickBooks
    Online chart of accounts from its CSV export, read and reviewed in the
    browser, then opened with gl-node 0.11.0's `openAccounts`. Decided
    2026-12-16; waits for the release.
42. **The move to gl-node 0.11.0** (released 2026-12-17, `docs/api-gaps.md`,
    *Shipped in 0.11.0*): the client generated from the tag; sign-in asks
    `me.bankFeed` and tells an older node "This node needs gl-node 0.11.0
    or later."; *Bank transactions* reads `bankFeed` and takes rows with
    no bank ids; *Posted* and the ticked delete ask `fromBank: true`.
    Decided 2026-12-18 (the maintainer), first of the steps on 0.11.0.
43. **Posting's progress:** *Post* on more than 200 bank transactions says
    how far it has got (*Posting 200 of 600…*), one call of 200 at a time;
    the import's approval says the same. Right after the move (the
    maintainer, 2026-12-18).
44. Then, in order, on 0.11.0: *Restore* and *Void*; Projects part 6, with
    batches and *Undo*; the register's project names and *Entered* time;
    Import accounts (41); importing transactions from files, and bank
    statements. The maintainer attaches sample exports (a QuickBooks
    *Journal* or *Transaction List*, a bank statement as CSV or OFX) when
    that step comes; only their format goes in the repo. Whether an import
    brings its projects is decided on the import screen's parity file.
45. **Starting a company over and its archives** (gl-node 0.11.0's node
    endpoint, operator key: `startLedgerOver`, `ledgerArchives`,
    `restoreLedgerArchive`, `deleteLedgerArchive`, `ledgerArchiveFile`),
    in *Settings › Node › Companies*, its parity file first. After the
    imports (the maintainer, 2026-12-18).

How a screen gets built: only once gl-node serves what it needs. No mock
data, no stand-ins, no workarounds. What a screen can't do goes in
`docs/api-gaps.md` as **blocked: needs endpoint X**, or as **needs a
decision** when it changes existing rows (void, cleared and reconciled
flags, overwriting the `.bean`, restoring old versions): on an append-only ledger those need a product
decision before anyone designs an endpoint. Before building a new unit,
the node side writes down its exact GraphQL addition for us to comment on;
the screen is built once that unit ships.

Not in gl-node 0.10.0, so not built or faked: live updates
(`transactionAppended` is in the schema, but no WebSocket serves it:
refresh after an action, or poll slowly), voiding a transaction or
restoring a deleted one, and the store areas (vendors,
customers, invoices, bills, reconciliation, recurring, receipts, `.bean`
upload). When a step is blocked by one of these, it goes in
`docs/api-gaps.md`; that list sets the order of the next node releases.

## Performance

The frontend rules are the `performance` skill. Two of them are built in
(maintainer, 2026-11-25):

- **The React Compiler** memoizes components at build time, so big screens
  don't redraw what didn't change. Measured when it was turned on: clean
  builds 9 s before, 9 to 11 s after; first-load JavaScript up 2 to 5 KB
  a page (about 2%).
- **Budgets that fail a commit:** `bun run budget` (first-load JavaScript
  at most 250 KB gzipped per page) and `tests/e2e/app/budgets.spec.ts` (per
  screen: at most one gl-node request on opening, content within 2 s, LCP
  within 1.5 s, CLS within 0.05). From step 4, data screens are measured on
  a large test ledger. A page with less than 1 KB left is marked *close*,
  and the check names those pages at the end without failing (the
  maintainer, 2026-12-06): the next feature on such a page plans how to
  make room (code loaded on demand) before it's built. Built 2026-12-06
  (`budgetStatus`, `scripts/check-bundle-budget.ts`); the register and
  P&L Detail were the first marked *close*. Room made 2026-12-16: the
  company menu's two *New company* forms sat in every page's first load
  and now load when *New company* is clicked, which took 9 to 12 KB off
  every page (the register, the largest, 251.3 KB to 242.2 KB). The
  bundler regroups the shared files whenever a page is added, and a
  regrouping alone can cost every page a kilobyte or more, so a page
  that's *close* can go over without being touched.

## Testing

- **`bun test`** for logic with no browser: the account tree and rollups,
  decimal sums and formatting, report period presets and compare ranges,
  the company store, error mapping.
- **Playwright against a real gl-node.** A harness starts the gl-node
  binary (`GL_NODE_BINARY`, defaulting to openledger-v2's
  `target/release/gl-node`; this repo never builds it) on loopback with a
  temporary data folder, `cors.allowedOrigins: ["http://localhost:3000"]`
  and a generated operator key. Each flow creates its own company through
  the UI or the node endpoint. gl-node serves at most 100 companies (its
  `maxLedgers`, which can't go higher), so every spec takes `test` from
  `tests/e2e/companies.ts`, which removes the companies a test made once
  it's done with them (2026-12-14; before, a full run used all 100).
  Totals on screen are checked against what gl-node returns for the same
  query. For report totals the UI adds up, a
  seeded single-currency ledger checks that Total Income − Total Expenses
  (display signs) equals `net`, that assets + liabilities + equity (stored
  signs) is 0, and that the trial balance's sums match `totalDebit` and
  `totalCredit`.
- **Seeding books goes through the `.bean`, never the API** (openledger-v2
  session, 2026-11-25). The API allows at most 7 `appendTransaction` a
  request and 60 requests a minute, so 10,000 entries would take about 24
  minutes and spend the tests' own request budget. Instead: create the
  company with `addLedger`, stop gl-node, append `open` lines then
  transactions (no `openledger-*` metadata; every account opened on or
  before its first use) to the ledger's `.bean` (the `ledgerPath` its
  `ledger.json` names), start gl-node again, and it adopts and signs them
  at boot. One `trialBalance` then checks the counts and totals. The
  global setup does this before any test runs (`tests/e2e/seeded-books.ts`,
  the harness's `restart`): `seeded-small`, with known figures, and
  `seeded-large`, 10,000 generated entries for the speed budgets (written
  fresh each run). Each has a READ key.
- **gl-node's rate limits are shared by the whole run:** it counts a
  key's GraphQL requests per company (each `/ledgers/<name>/graphql`,
  and `/node/graphql` for the operator key, has its own count; 120 a
  minute by default) and, without an accepted key, the client address's
  (60 a minute); every Playwright worker is 127.0.0.1. Tests mostly make
  their own company, and making and removing one costs two requests on
  the node endpoint with the one operator key: by 290 tests a full run
  went past 120 in some minutes (2026-12-16), so the test node sets
  `http.rateLimit.perKey` to 6,000, the most gl-node takes (it can be
  set since 0.5.0; this note used to say it couldn't). A rate-limit refusal
  in a test is a test-design problem, not a UI bug, and is reported as
  such.
- **Plaid** flows run in Plaid's sandbox when the gl-node under test has
  sandbox credentials, using `connectSandboxBank` to skip Link. Without
  credentials those flows are skipped, and the run says so.
- **Side by side with the old app.** Each screen is compared with the old
  one. Where the old app cannot run (it needs its Supabase backend), the
  comparison is against its code and the impeccable skill's screenshots of
  ours.

## Questions for the maintainer

1. **Themes.** *Answered 2026-11-24:* Light and Dark only, as the old menu
   offers. The old app's three hidden skins (Modern, America 250, Pretty)
   are not ported at all.
2. **Home.** *Answered 2026-11-24:* Home stays out of the rail until its
   dashboard is backed, and the logo and `/` open Bank Transactions. Home
   comes back later: its greeting, create actions and dashboard metrics
   are owed once the register and entry forms exist. *Built 2026-12-08*
   (step 28).
3. **Copy that names someone else.** *Answered 2026-11-24:* the chart of
   accounts' column reads *Balance* (not *QuickBooks balance*), and report
   headers show the active company's label (not the placeholder *John Doe*).
4. **Removing a company.** *Answered 2026-11-24:* the trash icon forgets the
   company in this browser only; the ledger stays on its node, untouched.
5. **Fetching bank transactions.** *Answered 2026-11-24:* yes, an *Update*
   button on Bank transactions calls `fetchBankTransactions` for every
   connected bank (admin keys).
6. **Report options that did nothing.** *Answered 2026-11-24:* they are
   left out, and *Display columns by* defaults to *Total only* (one Total
   column); its options are Total only, Weeks, Months, Quarter, Years.

## Risks

- **CORS and desk machines.** The app on Vercel is HTTPS; a node on a
  desk machine over plain HTTP is refused by the browser unless it is
  localhost. Local development is fine; real use needs an HTTPS node.
- **Query cost.** gl-node allows a weight of 4,096 per request and a report
  weighs 512, so at most about seven reports in one request. A columnar
  report (one column per month, say) is split into several requests.
- **Unknown role.** Until `me` exists, the app cannot tell a read key from
  an admin key, so an action can be shown and then refused (`FORBIDDEN`).
  The message must be clear; `me` fixes it.
- **sessionStorage ends with the tab.** Keys are pasted again in every new
  tab and after the browser closes. That is the decision for now; entry
  013's sign-in replaces it.
