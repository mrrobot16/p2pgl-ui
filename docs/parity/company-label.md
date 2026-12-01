# Parity: the company's name (label), step 12b

Status: checklist written 2026-11-30 with the maintainer's answers
(2026-11-30: set in Settings › Company, as QuickBooks' Settings › Company;
Create company and Add company ask *Company name* and fill *Company ID*
from it; sign-in's *Company* field renamed *Company ID*; the picker's
menu shows the ID under a name that differs); the wording below approved
2026-11-30; built 2026-11-30.

**New work on gl-node 0.6.0.** A company has two names: its **Company ID**
(the ledger's name: 1 to 40 of a-z, 0-9 and -, in its address, never
changed) and its **Company name** (the label: free text, 1 to 100
characters, a record in its books, so every server of the company shows
it; none until one is set). gl-node: `me { label }` (any key),
`setLabel(label)` (admin; spaces at either end dropped; `INVALID_INPUT`
otherwise), `addLedger(…, label)`, and `label` on the node endpoint's
`ledgers`. Wherever a company is named, the Company name shows, or its
Company ID until one is set.

Marks: `[ ]` to build, `[x]` built and checked, **waiting:** a gl-node API,
**left out:** not backed.

## Where the name shows

- [x] The company picker: the button and each company in its menu show the
      Company name; in the menu, the Company ID under it in small grey
      when it differs (two companies may share a name)
- [x] Report headers (Trial Balance, Balance Sheet, Profit and Loss)
- [x] *Your key to <Company name>* after creating a company
- [x] Kept with the company in this tab from `me`: at sign-in, after
      switching, and after *Edit* below; a name changed on another browser
      shows here after the next sign-in or switch, or on Settings › Company

## Settings › Company (`/settings/company`)

QuickBooks' *Settings › Company*: a *Company info* card of rows with
*Edit*, in the old app's look.

- [x] A settings group *Company* with *Company*, after *Account*; every key
      may open it (`me`), so it's where *Settings* goes for a key that may
      not manage users
- [x] Title *Company*; a card *Company info* with rows *Company name* (the
      name, or *None set* in grey) with *Edit*, and *Company ID* (no
      *Edit*: it can't be changed)
- [x] The page asks `me` once (one request), so a name set elsewhere shows
- [x] *Edit* (admins only: `setLabel` in `allowedFields`): the side panel
      *Company name*, one field *Company name* (hint *Shown wherever this
      company is named, on every server of it.*), *Cancel* / *Save*; toast
      *Company name saved*; gl-node's refusal in its words under the field

## Create company and Add company

- [x] Also changed with the ID's wording: *A company with that ID already
      exists on this node.*, and sign-in's *This node has no company with
      that ID.*
- [x] Fields: *Node* (Create company only), *Company name* (free text,
      placeholder *Acme Books, LLC*), *Company ID* (placeholder
      *acme-books-llc*, hint *Lowercase letters, digits and hyphens. It's in
      the company's address and can't be changed.*), *Your name*,
      *Operator key* (Create company only)
- [x] *Company ID* fills itself from *Company name* as it's typed
      (*Acme Books, LLC* → *acme-books-llc*: lowercase, accents dropped,
      every other run of characters a hyphen, at most 40) until it's
      edited by hand
- [x] `addLedger(name, newMeshPorts, label)`; an empty Company name is
      *Enter the company's name.*; gl-node's refusal of the name in its
      words under *Company name*
- [x] **Changed:** the old *Company name* field (the ledger's name) is now
      *Company ID*; its errors say *Enter the company's ID.* and *Use 1 to
      40 lowercase letters, digits and hyphens.*

## Sign-in

- [x] **Changed:** the *Company* field (the ledger's name) is *Company ID*,
      as everywhere else

## Settings › Node › Companies

- [x] The *Company* column: the Company name, the Company ID under it in
      small grey; the ID alone when no name is set

## Also in this step

- [x] Bank Transactions' webhook items tested: a sandbox company whose
      `ledger.json` sets `plaid.webhookUrl` (Plaid's sandbox accepts an
      address nobody serves, tried 2026-11-30): *Send bank updates to this
      server* (toast *1 bank sends its updates here*), then *Send <bank> a
      test update* (toast *Plaid will send <bank>'s update shortly*)

## Proof

- [x] bun test: the Company ID from a name; the name kept from `me`
- [x] Playwright against the test node: create a company with a name
      (an empty one refused), its ID filled from it; the picker, a report
      header and Settings › Company show the name; *Edit* refuses an empty
      name and saves a new one as gl-node keeps it, which another key sees
      on sign-in; a read key sees no *Edit* and *Settings* opens Company;
      the picker's menu shows the ID under a name that differs; sign-in
      with *Company ID*; Add company with a name and an ID typed by hand,
      and the Companies screen shows both; the webhook items on a company
      with a webhook URL. Budget: Settings › Company is one request;
      230.6 KB first-load JavaScript
