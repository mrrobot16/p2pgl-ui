# Parity: node status

Status: checklist written 2026-11-29 with the maintainer's answers
(2026-11-29: Settings › Books › Node status; `verify` on a button; the
wording below approved); built 2026-11-29.

**New work.** Neither the old app nor QuickBooks has this screen (the old
Settings › Books › Ledger page was a file manager over the `.bean`, which
gl-node doesn't serve). It is built in the old app's look: the settings
layout, its headings, tables and buttons.

gl-node (all shipped in 0.5.0, any key): `health` (status, heads, peers,
version), `peers` (their ids), `verify` (structure, balance assertions,
quarantine, unreadable blocks). `verify` hashes every record: half of a
request's query cost, and slow on big books.

Marks: `[ ]` to build, `[x]` built and checked, **waiting:** a gl-node API.

## The page (`/settings/node`)

- [x] In the settings menu, a group *Books* under *Account*, with *Node
      status*; title *Node status*
- [x] *This node*: *Address* (the node the company is opened on, its URL
      as the person signed in with it; the maintainer, 2026-11-29),
      *Status* (gl-node's word, *OK* for `ok`), *Version*, *Peers
      connected*, *Heads* (*the books' latest entries*); from one request
      with the peers
- [x] *Peers*: a row per peer id, in monospace. **Replaced** by *Peers*,
      below, on gl-node 0.10.0
- [x] Loading: skeletons; failures: the connection message with *Try again*

## Peers (gl-node 0.10.0's `meshPeers`)

Decided with the maintainer, 2026-12-15 (`docs/api-gaps.md` item 15).
gl-node lists every server the company syncs with, connected or not. Each
server keeps its own names for the others.

- [x] A table, in gl-node's order: *Peer*, *Status*, *Last heard from*,
      *Address*; still the page's one request
- [x] *Peer*: its name, its id shortened under it (the whole id on hover);
      without a name, the id alone
- [x] *Status*: *Connected* or *Not connected*
- [x] *Last heard from*: the date and time in the person's time zone; *Not
      since the last restart* when gl-node has none (it keeps the time in
      memory only)
- [x] *Address*: the web address as text with *Copy*, to sign in to the
      company on that server; under it the network addresses, which gl-node
      gives to an admin's key only; neither: a dash
- [x] *Peers connected* reads *1 of 2*, counted from the same list; *0* with
      no peers
- [x] No peers: *This company has no peers.*
- [x] With a peer unnamed, an admin's key sees *This node's operator can
      name peers in Settings › Node › Companies.* above the table; other
      keys don't
- [x] Read on opening only (the maintainer): reload the page for news

## The books (`verify`, on a button)

- [x] *Check the books* runs `verify`; while it runs, the button says so and
      waits
- [x] Structure: *The books check out: N records checked.*, or *N problems
      found* with the list (and *N more not listed* when gl-node cut it
      off)
- [x] *Balance assertions: P of E hold*; the failures: *Account*, *Date*,
      *Expected*, *Actual* (an actual gl-node rounded is marked so)
- [x] *Quarantined: N records held aside, not in the books*, with their ids
      (gl-node lists 1,000 at most); *Unreadable blocks: N*; each shown
      only when there are any
- [x] *Check the books* again after it ran: it asks again

## Proof

- [x] bun test: the structure line, the assertions line, the quarantine
      line, the status word
- [x] Playwright against the seeded companies: the node's status, version
      and no peers, from one request and no `verify` until asked; *Check the
      books* on the small company (it checks out, no assertions) and on one
      with a balance assertion that fails (the failure's row, accounts
      written `Assets › Bank` as elsewhere); pressed again, it asks again.
      Budget: one request; 229.1 KB first-load JavaScript
- [x] bun test: an id shortened, *1 of 2*, the time and *Not since the last
      restart*
- [x] Playwright, a company on two real servers (`peers.spec.ts`): the
      table unnamed and named, its one request, *Copy*, the network address
      and the line about names for an admin's key and neither for one that
      only reads; *Not connected* once the other server stops; *Not since
      the last restart* after the company restarts. 237.2 KB first-load
      JavaScript
