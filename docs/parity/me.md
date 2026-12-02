# Parity: who the key is (`me`), step 12a

Status: checklist written 2026-11-30 with the maintainer's answers
(2026-11-30: the wording below approved; removing your own access allowed,
with its own confirm; switching asks `me` again); built 2026-11-30.

**New work on gl-node 0.6.0.** The old app knew its user from its own
sign-in; gl-node's `me` says who a key is: `ledger`, `label`,
`fiscalYearStart`, `role` (`READ`, `WRITE`, `ADMIN`, `OPERATOR`),
`userId`, `name`, `expires`, and `allowedFields` (every root field the key
may run on this node). The rules are `docs/plan.md`, *`me`*. The label's
screens are step 12b.

Marks: `[ ]` to build, `[x]` built and checked, **waiting:** a gl-node API,
**left out:** not backed, **12b:** the label's step.

## Asking `me`

- [x] Sign-in asks `me` in place of `health`, alone, and keeps its answer
      with the company in this tab (sessionStorage, like the key)
- [x] Create company asks `me` with the new person's key once it's granted
- [x] Switching companies forgets the answer kept for the company switched
      to, and the page asks again after the reload: a role, a name or the
      node's settings may have changed since. While it asks, the shell
      shows with its skeletons; if it's refused, the connection message
      with *Try again* and *Sign out*
- [x] A company kept by an earlier version (no answer kept) is asked the
      same way
- [x] The budgets: a screen opened with the answer kept still makes one
      request

## The account menu (top header, right)

- [x] The button: the initials of the person's name (two letters, *Olive
      Operator* → *OO*) and the name; *Operator* (initial *O*) for the
      operator key
- [x] The menu: the name, then *Admin* / *Standard* / *Read only* /
      *Operator* (Manage users' role names), then *Key works until Dec
      31, 2026* (none without an expiry; the last day, in UTC, as
      gl-node says), then *Sign out*

## What a key can't do is hidden (`allowedFields`)

- [x] The navigation leaves out a screen whose first request isn't
      allowed: Reports (`trialBalance`, `balanceSheet`,
      `incomeStatement`), Chart of Accounts (`accounts`), Transactions
      (`journal`), Bank Transactions (`connectedBanks`), Manage users
      (`accessList`), Node status (`health`). Settings › Node ›
      Companies stays (it uses the operator key typed there)
- [x] An address of a screen left out: *Your key can't open this page.*
      with a link to the first page it can (*Go to <page>*), inside the
      page's frame so its menu stays. Bank Transactions says *Bank
      connections aren't set up on this node.* instead: any key reads the
      banks, so only the node leaves them out
- [x] Buttons and menu items left out when their mutation isn't listed:
      - Transactions: *New transaction* (`appendTransaction`)
      - Bank Transactions: *Link account* and its ▾ (`createPlaidLinkToken`,
        `connectBank`, `refreshBankAccounts`, `disconnectBank`), the
        mapping panel's changes (`mapBankAccount`, `unmapBankAccount`),
        a card's pencil, *Update* (`fetchBankTransactions`), *Post* and
        *Exclude* with their checkboxes and the batch bar
        (`classifyBankTransactions`, `ignoreBankTransactions`)
      - Manage users: *Add user* and each row's *Edit* ▾ (`grantAccess`,
        `renameUser`, `revokeAccess`)
      - Node status: *Check the books* (`verify`)
- [x] The *needs an admin key* messages stay, for a refusal that still
      comes (a role changed since `me` was asked)

## Manage users: your own row

- [x] Your row (by `userId`) reads *Olive Operator (you)*
- [x] *Remove access* on your row asks *Remove your own access?* / *Your
      key stops working on every server of this company, and this browser
      forgets the company.* [*Remove my access*]; then the company is
      forgotten here and the page goes to the next company, or to sign-in
- [x] *New key* and *Change role or expiry* on your row: as for anyone,
      and the new key replaces yours in this browser (yours stops)

## Banks: the sandbox tools and webhooks

Shown only where `allowedFields` lists them: the sandbox tools where this
node's Plaid is in sandbox, webhooks where it has a webhook URL; admin
keys only.

- [x] *Link account* ▾: *Connect a test bank* (`connectSandboxBank`,
      Plaid's First Platypus Bank); toast *First Platypus Bank connected*
- [x] Per bank in the ▾: *Send <bank> a test update*
      (`fireSandboxWebhook`), toast *Plaid will send <bank>'s update
      shortly*: Plaid refuses a test update to a bank without a webhook
      URL (`SANDBOX_WEBHOOK_INVALID`), and since gl-node 0.7.0 `me` lists
      `fireSandboxWebhook` only where the node has one (`docs/api-gaps.md`,
      item 16; until then the item also needed `updateBankWebhooks`);
      *Make <bank> ask to log in again* (`resetSandboxLogin`),
      toast *<bank> will ask to log in at its next update*
- [x] *Link account* ▾: *Send bank updates to this server*
      (`updateBankWebhooks`); toast *<n> banks send their updates here*
      (*1 bank sends its updates here*). This and the test update are built
      but tested by neither test runner: they need a node with
      `plaid.webhookUrl`

## Proof

- [x] bun test: initials, role names, the expiry line, which navigation
      and actions a list of allowed fields keeps
- [x] Playwright against the test node: sign-in keeps `me`'s answer (one
      request, none again on later screens); the account menu for an admin,
      a read key with an expiry and the operator key; switching asks again
      (once), and a key refused since says so with *Sign out*; a read key
      sees no *New transaction*, no Manage users (Settings opens Node
      status), no bank changes, and the form's address says it can't open
      it; a write key posts in the inbox without *Update* or *Link account*;
      a node without the company's bank feed leaves Bank Transactions out;
      your own row, your own new key, and removing your own access; the
      sandbox tools on a sandbox company (connect a test bank through the
      menu, choose its account, make it need a login and see the notice).
      Budgets: the bank screen is one request for a read key (was two)
