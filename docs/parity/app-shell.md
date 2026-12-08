# Parity: app shell, themes and UI kit

Status: step 2 built 2026-11-24. Every line is ticked, waiting for an API,
or arriving with the step named on it.

Old app: `src/components/layout/*`, `src/components/theme/*`,
`src/components/ui/*`, `src/app/globals.css`, `src/styles/tailwind-overrides.css`,
`src/constants/apps.ts`, `DESIGN.md`.

Marks: `[ ]` to build, `[x]` built and checked against the old screen,
**waiting:** a gl-node API it needs, **left out:** a placeholder in the old
app (disabled, or a toast saying it isn't available), which we don't copy,
**step N:** built with that step's area.

Checked against the old app's code and screenshots of ours in light and dark
(the old app can't run without its Supabase backend). Behaviour is tested
on the shipped export (Playwright project `app`) and, for parts no built
screen shows yet, on the development-only UI kit page `/dev/ui-kit`
(project `kit`).

## Tokens and themes

- [x] Every CSS variable of `:root` and `.dark` ported with the same names
      and values (`src/styles/tokens.css`)
- [x] Modern, America 250 and Pretty (hidden in the old app): **left out**,
      not ported (plan question 1, answered: Light and Dark only)
- [x] Font stack `"Avenir Next forINTUIT", "Avenir Next", Avenir, Helvetica,
      Arial, sans-serif`; never Inter or system-ui
- [x] Body background `--color-container-background-accent`, text
      `--color-text-global`
- [x] The `.qbo-checkbox` (20px, grey border, green when checked, the
      indeterminate dash, focus outline)
- [ ] `.tw-override` report and header rules (`.header`, `.header-reports`,
      `.header-filters`, `.page-title`, `.page-content`): **step 4**, with
      the reports that use them
- [x] Print rules: `.no-print`, rail and header hidden, the report card
      prints alone (`src/styles/shell.css`)
- [x] Theme menu in the top header (*Choose theme*, a check beside the
      current one, closes on outside click and Escape); default follows
      the system
- [x] The old app's reset of a stored hidden skin: **left out**, as there
      are no hidden skins to reset

## App shell

- [x] `p-[6px] pl-0` frame on the accent background; rail on the left;
      header and content on the right; content scrolls, rounded bottom
      corners (`--radius-x-large`)
- [x] Page title `newGL - <page>`, default `newGL` (**changed:** the
      product is newGL, not the old *New GL*); description *The GL of
      accountants, by accountants, for accountants.*

## Side rail

- [x] 73px wide, `--color-sidebar-background`; logo (26px, `/logo.svg`,
      alt *newGL*) linking to `/`. **changed:** the newGL mark, a green
      circle with an N
- [x] Square items: 72px tall, 24px icon in a 36px shell, 11px label;
      hover and active shell filled with the nav colour
- [ ] Reports (`BookOpen`), active on `/app/reports…` (`/reports…` until
      2026-12-02): **step 4**
- [x] Accounting (`Landmark`): click goes to its first item; hover (350ms
      intent delay) or keyboard focus opens its flyout; Escape closes and
      returns focus; leaving item and flyout closes. **Fixed on the way:**
      in the old app, Escape with focus inside the flyout reopened it as
      focus went back to the icon. Shown once it has a page (**steps 5
      and 6**)
- [x] Accounting stays active on its pages and on pages under them
- [ ] Home: **waiting:** its dashboard (the register, the entry forms).
      Hidden until then; the logo and `/` open Bank Transactions instead
      (plan question 2, answered; `/` becomes that redirect in **step 6**).
      Owed: Home comes back with its greeting, create actions and metrics,
      and the logo goes home again
- [x] Expenses, Sales, More apps: hidden while none of their items is
      backed (a category with no pages is not shown)
- [x] Settings (bottom-pinned): hidden until a settings page is backed

## Flyouts

- [x] Category flyout: 256px card, uppercase title, items with a 16px
      icon, hover background
- [ ] More apps flyout, two levels: built with the first More apps
      category (Customer Hub or Team, both **waiting:** the store, 015)
- [x] Locked items (grey, `Gem` icon): **left out**; the old app has the
      support but lists none

## Top header

- [x] 57px, rounded top corners, theme menu on the right
- [x] Company picker on the left (docs/parity/companies.md)
- [x] Avatar menu (initial, name, *Sign out*); the person's name
      **waiting:** `me`, the company's label until then
- [x] Skeletons the size of the real controls while loading
- [x] Menus close on outside click and on Escape (focus back to the
      trigger)

## Page header (list screens)

- [x] Breadcrumb row: *section / title*, 14px; an optional right side
- [x] *Give feedback* on the right of the breadcrumb: **left out** (disabled
      in the old app)
- [x] 32px title, actions on the right, 22px gap below

## All apps sub menu (pages under `/app`, the old `/all-apps`)

- [x] Left sub menu, 256px, slides in and out (300ms, none with reduced
      motion, none on first paint); *Hide sub menu* / *Show sub menu*;
      starts closed and remembers the choice in localStorage
      (`newgl:app-submenu-open`), and still works for the
      visit when storage is blocked
- [x] Accordion of categories, one open at a time; the active page's
      category opens itself; active item highlighted
- [x] Only backed items listed
- [x] `/app` alone goes to the first listed item (Chart of Accounts,
      2026-11-28), in the browser: a static export can't redirect on the
      server
- [x] **new** (the maintainer, 2026-12-07, wording approved): coming
      back to a page as it was left. A page's filters live in its address,
      so the browser's Back, a reload, a bookmark and the Journal Entry
      form's way out bring them back:
      - Transactions: *Dates*, the search and the page;
      - a register: the account, *Dates* and the page;
      - Bank Transactions: the account, the tab (*Pending*, *Posted*,
        *Excluded*), the search, the date and category filters and the
        page;
      - Chart of Accounts: the search and the type filter;
      - P&L, Balance Sheet, Trial Balance, P&L Detail: already all in the
        address.
      The tab remembers each page's last address (sessionStorage, per
      company). The ways in that name no filters open a page there: the
      side menu, the Reports list, and the Journal Entry form's way out
      when it didn't open from the list. A link that names an account
      (*View register*, *Run report*) opens that account; a register's
      last *Dates* and page come back if it's the account last shown. An
      open entry isn't remembered: the list comes back with no entry open.
      The defaults come back by hand (default *Dates*, empty search,
      page 1). A page number past the end shows the last page.
      Built 2026-12-07: the addresses carry `search`, `page`, `tab`,
      `dates`, `category` and `type` beside what they had; the tab's
      memory (`remembered-addresses.ts`, loaded once the page shows) is
      kept per company in sessionStorage; the sub menu, the rail's flyout
      and square, the Reports list and a report tab that names no filters
      open a page there; *View register* and the inbox's *Go to bank
      register* bring a register back for the account last shown.
      Playwright `remembered-filters.spec.ts`: Transactions through the
      form, the side menu, a reload and an open entry; a page past the
      end; page 3 on 10,000 entries; Chart of Accounts and a register; the
      reports; the bank inbox

## UI kit (`src/components/ui`)

- [x] Button: pill, sizes sm 32px, md 34px, lg 48px (the old code's; its
      DESIGN.md says 40px); primary, secondary, ghost, destructive; loading
      spinner; icons; one blue focus ring
- [x] Icon button, input field (label, error with icons, hint, sizes, focus
      ring, disabled colours), number field (currency, right-aligned),
      select (search, *+ Add new*, right labels, group headers, help text,
      checkmark, sizes, *No matches*), filter select, textarea, checkbox
      (indeterminate), radio group
- [x] Modal (focus trap, Escape, backdrop click, focus returns), confirm
      dialog host (resolves false with no host; its confirm button is the
      secondary look, as in the old app), dropdown menu, tooltip
- [x] Table parts, card (12px radius, hairline border, no shadow in light
      and dark), badge, skeleton
- [x] Toasts: success, error (an alert, 7s), info (4s); title and
      description; top right

- [x] **new** (the maintainer, 2026-12-03; the old app has none): every
      table's columns resize with the mouse (`column-resize.tsx`): a thin
      grey line between the columns, down the headings and every row (the
      maintainer's example; not on a journal entry's lines, which keep
      their dotted ones), its handle at each heading's right edge, a darker
      grey under the mouse, while dragging or focused; double-click puts the column back; once focused, the arrow
      keys widen or narrow it by 16px. A column is never under 48px. One
      column takes what's left (Bank description, Description, Memo, Name,
      Account, Status): a widened column takes its room first, down to
      160px, then the table grows and scrolls sideways. Widths last for the
      tab's session (sessionStorage), per table; each report keeps its own,
      and a report shown with other columns starts over. On Bank
      Transactions (three tabs), Transactions, the register, the chart of
      accounts, the reports and their drill-down, a transaction's details,
      a journal entry's lines (Account, Debits, Credits), Node status,
      Manage users and the node's companies
- [x] **new** (the maintainer, 2026-12-04; gl-node 0.8.0's 504
      `REQUEST_TIMEOUT`, `docs/api-gaps.md` item 20): a request that runs
      past the node's time limit. A read (a screen opening, a report, a
      list) says *This took longer than the node allows. It may still be
      working on it, so wait a moment before trying again.* with *Try
      again* usable after 10 seconds. A write (posting, excluding, saving)
      is never sent again by itself: the screen reads again, and a toast
      says *The node took too long to answer. Your change may still have
      been saved: the page now shows what was.* Built 2026-12-04: the
      client tells a timed-out query from a timed-out mutation; *Try
      again* is one button for every screen's read failure; a write's
      timeout asks every screen's data to be read again, the node's
      companies too. A write whose failure shows in its panel (New
      account, the node's company panels) says the same words there.
      bun test (the client and the messages); Playwright, gl-node's 504
      stood in for: the Profit and Loss with *Try again* disabled for 10
      seconds, then the report; *Make inactive* not sent again, the chart
      read again, the toast
- [x] **new** (the maintainer, 2026-12-05, wording approved): adding a
      record from where it's picked. Every account picker offers *+ Add
      new* to a key `me` lets open accounts (`openAccount`): it opens the
      chart's *New account* panel over the page; once saved, the page
      stays where it was and the new account is picked there. A name typed
      into the picker that matches no account shows as *+ Add new
      "Coffee"*, and the panel opens with it as the name. Built on the
      bank accounts panel's *Import to* (step 14; the typed name is new
      there too); next, the bank inbox's *Category*
      (`docs/parity/bank-transactions.md`) and the journal entry's lines
      (`docs/parity/transactions.md`). Vendors, customers, employees, and
      products and services get the same in their pickers: **waiting:**
      gl-node's store (015). Built 2026-12-05 on all three account
      pickers: the select passes the typed name to its add-new row, and
      *New account* starts on it; Playwright for each picker
- [x] **new** (the maintainer, 2026-12-06, wording approved): clearing a
      choice. In a select whose choice may be left empty (the bank inbox's
      *Category*, in the row and its detail form; a journal entry line's
      *Account*; the bank accounts panel's *Import to*), erasing the whole
      text with Delete or Backspace (or selecting it all, then Delete)
      clears the choice; leaving the field keeps it empty, and the list
      stays open to pick another. In *Import to*, empty is *Not imported*,
      as *Stop importing* is. A select that must have a value (a form's
      *Account type*) keeps its choice, as before. Built 2026-12-06: the
      select's `clearable`; Playwright on a journal line (Delete after
      selecting all, and Backspace letter by letter), a bank row's
      category (still clear after a reload), and *Import to* (not mapped
      on *Save*)

## Proof

- [x] Playwright `app`: the shell, hidden areas, the theme menu and its
      memory, Escape, token colours in light and dark
- [x] Playwright `kit`: the flyout by hover, a passing pointer, keyboard and
      Escape; the sub menu and its memory; the select, modal, confirm
      dialog, toasts, dropdown; a screenshot in light and dark
- [x] bun test: navigation (visible categories, active category, current
      item, rail links)
