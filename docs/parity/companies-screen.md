# Parity: companies on a node (Settings › Node › Companies)

Status: checklist written 2026-11-29 with the maintainer's answers
(2026-11-29: Settings › Node › Companies, for the node the open company is
on; the operator key asked once and held only while the page is open; the
page always in the menu, explaining itself on a closed node; the wording
below approved); built 2026-11-29.

**New work.** The old app had no screen for a node's companies (one
organization per sign-in). The old settings layout and parts (the left
menu, the side panel, the confirm dialog, toasts, the row's action menu),
with QuickBooks' table structure. gl-node's node endpoint (`/node/graphql`,
all shipped in 0.5.0): `ledgers`, `addLedger`, `restartLedger`,
`removeLedger`, `inviteLedger`, `joinLedger`, `acceptLedger`; every one
takes the node's operator key.

Marks: `[ ]` to build, `[x]` built and checked, **waiting:** a gl-node API,
**left out:** not backed.

## Settings

- [x] A group *Node* with *Companies* (`/settings/companies`), after
      *Books*; always shown

## The operator key

- [x] *Companies on <host:port>* / *Enter this node's operator key to see
      and manage its companies. It isn't kept: leaving this page forgets
      it.*; *Operator key* (hidden as typed), *Continue*
- [x] Checked by listing the companies; a wrong key: *That isn't this
      node's operator key.*; other failures in the connection's words
- [x] Held in the page's memory only: never in sessionStorage or
      localStorage; leaving the page or reloading asks again
- [x] A node that keeps `/node/graphql` closed (an installer's server):
      the server commands (Create company's hint) in place of the key

## The companies (`ledgers`)

- [x] Columns *Company*, *Status* (*Served* / *Not served: <reason>*),
      *Node id*, *P2P port*, *Action*; by name
- [x] A company's label: its name, the Company ID under it (step 12b,
      `docs/parity/company-label.md`)
- [x] Row menu: *Restart* (toast *<company> restarted*), *Invite a
      server*, *Remove*
- [x] *Remove* asks first: *Remove <company> from this node?* / *It stops,
      and its folder moves aside on the server. Its other servers keep
      their copy.* [*Remove*]

## The panels (the old side panel)

- [x] *Add company*: *Company name*, *Company ID* (step 12b), *Your name*;
      the company and its first
      admin (Create company's checks and refusals), then *Your key to
      <company>* shown once with *Copy*; *Continue* keeps the company in
      the company picker beside the open one, which stays open
- [x] *Invite a server to <company>*: *This server's address* (this node's
      host, editable); *Invite*, then *Send this invitation to the other
      server's operator:* with the line and *Copy*
- [x] *Join from an invitation*: *Invitation*, *This server's address*,
      *P2P ports* (the installer's range); *Join*, then *Send this reply
      back to the inviting server's operator:* with the line and *Copy*,
      and *This server now trusts:* with the node ids
- [x] *Accept a reply*: *Reply*; *Accept*, toast *<company>: <address>
      joined*
- [x] gl-node's refusals in its words, in the panel
- [x] *Name its servers* in a company's row menu (the maintainer,
      2026-12-15; gl-node 0.10.0), while it's served: the side panel *Name
      the servers of <company>*, with each of its other servers (its id,
      *Connected* or *Not connected*, its network address), a *Name* and a
      *Web address*. *Each server keeps its own names: the others don't see
      these.* None: *This company has no other servers.*
- [x] One *Save* sends the servers changed, one call each; an empty box
      clears what was there; toast *Servers named*. One refused: gl-node's
      words under that server, the panel stays open, and the ones saved
      aren't sent again

## Proof

- [x] bun test: the invitation's address and the shown host from the node
      URL
- [x] Playwright against the test node: the menu opens the screen; a wrong
      key is refused, the right one lists the companies with their node id
      and port, and the key is in neither storage and gone after a reload;
      Add company shows a key that works as admin and keeps the company
      beside the open one, and a name already there is refused; Restart's
      toast; Remove asks, Cancel keeps it, Remove takes it off the node; a
      closed node endpoint shows the server commands; invite, join and
      accept between the test node and a second node, both through the
      screen. Budget: one request; 228.3 KB first-load JavaScript
- [x] *Name its servers* (`peers.spec.ts`, two real servers): an address
      gl-node refuses shows its words and saves nothing; a name and address
      saved, then cleared; a company with no other server says so. bun
      test: what's sent, and what counts as changed. 236.9 KB first-load
      JavaScript
