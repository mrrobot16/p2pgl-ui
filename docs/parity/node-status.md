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
- [x] *Peers*: a row per peer id, in monospace, under *gl-node names each
      peer by its id only; their addresses aren't shown yet.*; none: *No
      peers are connected.* Each peer's address: **waiting:**
      `docs/api-gaps.md` item 15
- [x] Loading: skeletons; failures: the connection message with *Try again*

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
