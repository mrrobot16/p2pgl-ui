# Parity: downloading the books as a `.bean` file

Status: checklist decided with the maintainer, 2026-12-08, and
built the same day.

Old app: Settings › Books › Ledger, a file manager over the `.bean`
(`src/app/(app)/settings/ledger/page.tsx`), with *Download* and *Copy to
clipboard* (`src/components/settings/ledger-download-panel.tsx`).
QuickBooks: *Export data*, under *Tools* in its gear menu.

gl-node 0.9.0: `GET /ledgers/<name>/ledger.bean`, for any key the company
accepts (`docs/api-gaps.md`, *Shipped in 0.9.0*). It's a clean copy of the
books, without signatures or access records.

Marks: `[ ]` to build, `[x]` built and checked, **left out:** not shown.

## The card (`/settings/company`)

- [x] A second card, *Export data*, under *Company info*. Every key sees
      it, read keys included
- [x] One row, *Beancount file*: *All your books as a .bean file, for your
      accountant or Beancount tools. It isn't a backup.*, with *Copy* and
      *Download*
- [x] Nothing is fetched until a button is clicked: the page still makes
      one request when it opens
- [x] The key goes in the request's header, never in an address
- [x] *Download* saves exactly what gl-node sends, as
      `<Company ID>-<date>.bean` (`acme-books-2026-12-08.bean`), with the
      date on this computer. Toast: *Books downloaded*, with the file's
      name under it
- [x] *Copy* puts the same text on the clipboard. Toast: *Books copied*
- [x] While one is working, its button says *Downloading...* or
      *Copying...*, and both wait. Leaving the page cancels it
- [x] Nothing of the file is kept in the app afterwards
- [x] A date range (the old app's *From* and *To*): **left out.** gl-node
      gives whole books, and a range cut out by the app could leave out
      opening entries and break the file
- [x] Upload, editing and versions (the old file manager): **left out**,
      as before

## When it fails

Said in red under the row's text.

- [x] The app's usual messages: the node can't be reached, the key isn't
      accepted, too many requests, the request took too long
- [x] A node before 0.9.0: *This node can't export the books yet. It needs
      gl-node 0.9.0 or later.*
      Such a node answers 401 to a good key here (it asks any address it
      doesn't know for the operator key), so after a 401 the app asks
      `health` with the same key to tell which it is
- [x] The browser refuses the clipboard: *Your browser didn't allow
      copying. Download the file instead.*

## Proof

- [x] bun test: the request, the file's name, each error
- [x] Playwright on a real 0.9.0 node, with a read key: the saved file and
      the copied text are gl-node's answer; an error; leaving the page
      cancels the request
- [x] Screenshots in light and dark; every page within 250 KB. *Built
      2026-12-08:* 233.2 KB
