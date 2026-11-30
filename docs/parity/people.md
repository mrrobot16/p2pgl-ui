# Parity: people (Manage users)

Status: checklist written 2026-11-29 with the maintainer's answers
(2026-11-29: Settings › Manage users; roles *Read only*, *Standard*,
*Admin*; the old side panel for the forms; the wording below approved);
built 2026-11-29.

**New work.** The old app had no people screen: its organization settings
said *Inviting teammates isn't available yet — each organization has a
single member for now.* QuickBooks' structure (`users-list.png`,
`users-add-user*.png`: *Manage users*, a users table with *Edit* ▾, *Add
user*) in the old app's look and parts (the settings layout's left menu,
the side panel, the confirm dialog, toasts). gl-node has no email or
invitations: a person's key is shown once, and the admin hands it over.

gl-node (all shipped in 0.5.0): `accessList`, `grantAccess`,
`revokeAccess`, `renameUser`; all admin only. A grant to someone listed
gives a new role, expiry and key, and stops their old key.

Marks: `[ ]` to build, `[x]` built and checked, **waiting:** a gl-node API,
**left out:** not backed.

## Settings

- [x] The rail's bottom *Settings* link (`Settings2`, the old app's), active
      on every `/settings` page; `/settings` alone opens its first page
- [x] The old settings layout: a left menu headed *Settings*, a group
      *Account* with *Manage users*; the old *AI*, *Billing*,
      *Organization* and *Ledger* pages: **left out** (nothing backs them)

## Manage users (`/settings/users`)

- [x] Title *Manage users*; *Add user* (the screen's green button)
- [x] *Search...* over names
- [x] Columns *Name*, *Role* (*Read only*, *Standard*, *Admin*), *Key
      expires* (`MM/DD/YYYY`, *—* for never), *Status* (*Active* /
      *Expired*), *Action*; by name
- [x] QuickBooks' *Email*, *Billable* and *Accounting firms* tab:
      **left out** (gl-node has no email, billing or firms)
- [x] *Edit* ▾: *Rename*, *Change role or expiry*, *New key*, *Remove
      access*
- [x] Loading: skeleton rows; a key that isn't an admin's: *Managing users
      needs an admin key.*; other failures: the connection message with
      *Try again*

## The panel (the old side panel)

- [x] *Add user*: *Name*, the role (radio buttons, each with gl-node's
      description: *Read only*: reports, balances, the journal; nothing that
      changes anything. *Standard*: also enters transactions and manages
      accounts. *Admin*: everything, including people and keys), *Key
      expires* (a date, empty for never); *Save* grants it; toast *<Name>
      added* once the key's panel closes (a toast would cover the key)
- [x] *Rename*: *Name*; toast *<Name> renamed*
- [x] *Change role or expiry*: the role and *Key expires*; asks first
      (*Give <Name> a new key?* / *Their current key stops working.*), then
      grants it
- [x] *New key*: asks the same, then grants the same role and expiry
- [x] After a grant, the panel shows *<Name>'s key*, the key, *Copy* (toast
      *Key copied*) and *Copy it now: it won't be shown again. Send it to
      <Name> safely; they sign in with it.*; *Done* closes it
- [x] gl-node's refusals (a name it won't take, …) in its words, in the
      panel

## Remove access

- [x] Asks first: *Remove <Name>'s access?* / *Their key stops working on
      every server of this company. If it's your own key, you lose access
      too.*; `revokeAccess`; toast *<Name>'s access removed*
- [ ] Marking your own row, or keeping you from removing yourself:
      **waiting:** `me` (the screen can't tell which person is you)

## Proof

- [x] bun test: role names and descriptions, the people's order and
      status, search
- [x] Playwright on companies of their own with an admin key: *Settings*
      opens Manage users with its columns; add a person, *Copy* puts the key
      on the clipboard, and the key works with the role chosen; rename (the
      key goes on working); a new role gives a new key and stops the old
      one; *New key* the same; remove access and the key is refused; a write
      key is told it needs an admin key. Budget: one request; 229.0 KB
      first-load JavaScript
