# Projects

Status: decided with the maintainer, 2026-12-15. Parts 1 and 2 built the
same day, parts 3, 4 and 5 on 2026-12-16.

Old app: none (its Customer Hub showed *No project tracking in this app*),
and no QuickBooks screenshot has one, so the design is ours, in the look of
the Chart of Accounts.

gl-node 0.10.0: `writeRecord` and `records` for the list, `ui-` metadata on
an entry's lines for the choice, and `groupedIncomeStatement(groupBy: { key:
"ui-dim-project" })` for the report.

Marks: `[ ]` to build, `[x]` built and checked, **waiting:** a gl-node API.

## In the books

- [x] A project is a record `event "ui-dimension-value" "<id>"`, with
      `ui-dimension: "project"`, its name (`ui-label`) and its status
      (`ui-status`: `not-started`, `in-progress` or `completed`); the first
      one also writes `event "ui-dimension" "project"`, gl-node's
      convention for what the dimension is
- [x] The id is made from the name (the maintainer): *Kitchen remodel* is
      `kitchen-remodel`, and `kitchen-remodel-2` when that one is taken. It
      never changes; a new name shows on every screen. The same new name
      given on two servers before they sync is one project
- [x] A change is another record with only what changed. Read in gl-node's
      order, the last value of each wins, so a name changed on one server
      and a status on another both hold
- [x] Nothing is deleted: entries keep their project
- [x] A line carries its project as `ui-dim-project: "<id>"`, each line its
      own (the maintainer). gl-node's report reads a line's own, and
      without one its entry's; the app never writes the entry's

## Part 1: the Projects page (`/app/projects`)

- [x] *Projects* in the Accounting menu, after *Transactions*; any key that
      reads the books sees it
- [x] A table: *Name*, *Status*, *Action*, by name
- [x] *Filter by name*, and a status filter: *All*, *Not started*, *In
      progress*, *Completed*; both kept in the address
- [x] *New project* and *Edit*, for a key that can write: a side panel with
      *Project name* and *Status*. A new one starts *In progress* (the
      maintainer)
- [x] *Enter a name.*; a name over 100 characters; *There's already a
      project with that name.* (capitals don't matter)
- [x] No projects: *No projects yet.*; none match: *No projects match.*
- [x] Loading and failures as the Chart of Accounts

## Part 2: in a journal entry

- [x] A *Project* column on the lines, after *Description*, adding and
      editing, asked with the form's one request. It shows once the company
      has a project a line can be given or already has
- [x] Completed projects aren't offered, but one stays on a line that has
      it, and is then offered on the form's other lines. An id with no
      project behind it (typed into the `.bean`) shows as the id
- [x] Only an income or expense line is given a project (the maintainer,
      2026-12-16): gl-node's report by project reads those lines alone, so
      one on a bank, asset, liability or equity line would count nowhere.
      On any other line, and before a line has its account, the box is
      greyed, and pointing at it says *A project goes on an income or
      expense line.* Changing a line's account to one of the others clears
      its project. Such a line that already has one (typed into the
      `.bean`, or from the entry's own) shows it and keeps it
- [x] The choice can be cleared
- [x] *+ Add new* in the picker, for a key that can write: *New project*
      with the name typed; saved, the line has it and what was typed stays
- [x] Editing: changing or clearing a line's project counts as a change,
      and the line's other keys stay. The bank's line and one with a total
      price keep the project they have
- [x] A project on the entry itself (typed into the `.bean`) shows on each
      line; saved, each line carries its own and the entry's is dropped
- [x] *Reverse* and *Save and Reverse* keep each line in its project, so
      the project's figures go back too
- [x] *Copy* carries it; *Export CSV* adds a *Project* column (the name)
      once the company has projects, and *Paste Excel* reads a fifth cell,
      by name or id. A copied or pasted line that isn't income or an
      expense comes without a project
- [x] The transaction's window: a *Project* column when a line has one, by
      its name, in every version of its history

## Part 3: the report (`/app/reports/by-project`)

- [x] *By Project* (`FolderKanban`) after *By Payee*, in the Standard
      Reports list and the report tabs. Title *By Project*; the card's
      heading *Profit and Loss by Project*. One request: the grouped
      statement, the accounts, and the project records for the names
- [x] The Profit and Loss in QuickBooks' sections
      (`docs/parity/report-sections.md`), with a column for each project
      that has income or an expense in the period, by name, then *No
      project* and *Total*. *No project* always shows, so the columns are
      seen to add up to *Total*; *Total* is gl-node's statement for the
      period, never the columns added up. An id on a line with no project
      behind it is a column headed by the id
- [x] Each column is one part of the answer: its totals add up its own
      rows, and its *Net Income* is gl-node's. Where gl-node rounded a
      figure in any column shown, the added totals are left out and the
      card says so, as on the Profit and Loss
- [x] Filters: *Report period*, *From*, *To*, and *Project*: *All
      projects*, then every project by name (completed ones too), then
      ids with no project behind them. The choice is in the address
      (`project=<id>`); choosing asks gl-node nothing again. The tabs
      carry the period to the other reports, not the project
- [x] One project chosen: its column alone, headed by its name. With
      nothing in the period: *No income or expenses for <name> in this
      period.*
- [x] More than 118 projects in a period (120 columns with *No project*
      and *Total*, as many as a statement by periods): the first 118 by
      name, and a note to choose one in *Project*. More than 1,000
      (gl-node's `TOO_MANY_GROUPS`): *This period has too many projects to
      show. Choose a shorter period.*
- [x] A figure opens the lines behind it, as on the Profit and Loss: a
      project's column lists only the lines gl-node counts under it (a
      line's own project, else its entry's; an empty one of its own means
      none), *No project* those with none, *Total* every line. The lines
      are read from the journal with each line's keys, in pages of 3,200,
      and chosen in the browser, as By Payee does: gl-node's journal has
      no filter by a line's key
- [x] *Expand all*, *Collapse all*, *Print*, the wide table's scrolling
      and the loading and failure states are the Profit and Loss's
- [x] On the Projects page: *Income*, *Expenses* and *Profit*, from a
      request of their own sent with the names' (the maintainer's
      exception to one per screen), a placeholder in each cell until it
      answers; a project with nothing in the period shows `0.00`. Income
      and expenses add up the project's rows of that one answer, each
      currency on its own; profit is gl-node's net. Where gl-node rounded,
      the two sums are left out and a note says so
- [x] *Report period*, *From* and *To* on the Projects page, starting on
      *All dates* and kept in the address; the names aren't asked for
      again. From after To: the figures are left out and the page says
      why. If the figures fail, the names stay, with *Try again*
- [x] A project's name opens the report on it alone, for the page's period
- [x] The page's filters now sit as the Transactions list's do: *Report
      period*, *From*, *To*, *Status* (labelled), then *Filter by name*

## Part 4: in Bank transactions

- [x] A *Project* box in a pending transaction's details, beside
      *Category*, once the company has a project to offer; *Memo* then
      takes the row below. Asked with the screen's one request
- [x] Income and expense categories only, as a journal entry's line: with
      no category, or a bank, asset, liability or equity one, the box is
      greyed and pointing at it says why; choosing such a category clears
      the project. Completed projects aren't offered
- [x] The row says *Project: <name>* under its category, details open or
      not, so nothing is posted to a project unseen
- [x] Kept with the category and memo for the browser session, until the
      row is posted
- [x] *Post*, on the row, in its details or for several ticked: a row with
      a project is sent as a split of one line for the bank's whole amount
      (`classifyBankTransactions`' `lines`, the only way gl-node takes a
      line's keys), which books the same two-line entry with
      `ui-dim-project` on the category's line; a row without one is sent
      as before
- [x] A *Project* column in the *Split* window, after *Description*: the
      row's project starts the first line; each line's box follows its
      category the same way; *Reset* goes back to the starting one, and a
      changed project counts as typed when closing
- [x] *+ Add new* in either picker, for a key that can write records:
      *New project* with the name typed, over the window; saved, the row
      or line has it
- [x] The Posted tab names a row's project under its category, as a
      Pending row does: *Project: Kitchen remodel*; a split names each of
      its lines' projects once (*Projects: Kitchen remodel, Attic*). Built
      with part 5. From each line's own key, asked for with the tab's
      entries (three more fields: a page of 10,000 weighs 2,100 of a
      request's 4,096); a project only on the entry itself (typed into the
      `.bean`) isn't named here

## Part 5: in the register

- [x] A *Project* box on the row for adding or editing, under *Memo* as
      *Account* is under *Payee*, once the company has a project or the
      entry carries one. Open on an income or expense account only;
      greyed, with the journal entry's hint, with no account or any other
      (a transfer's always). Another account that takes none clears it.
      A completed project is offered only while the line has it. Saved as
      `ui-dim-project` on that account's line, never the register's own.
      A new row starts without one
- [x] A *Project* column in the row's split lines, after *Description*,
      as in the bank's *Split* window: *Split into multiple accounts*
      takes the row's account and project to the first line
- [x] *+ Add new* in the box and in a line's, for a key that can write
      records: *New project* with the name typed; saved, the row or line
      has it and what was typed stays
- [x] Editing a row: its line's project shows (a split's lines each
      their own); changed or cleared, the line is sent as chosen and keeps
      its other keys; a change of project alone counts as a change. A
      project on the entry itself shows on its lines and is saved on each,
      the register's line too, the entry's key dropped, as the form does.
      **Fixed with this:** since part 2 an edit in the row dropped such an
      entry's project without showing it. One saved on a line that takes
      none stays, greyed, until its account changes
- [x] The row's requests are unchanged: the accounts' and the entry's
      already ask for the project records (part 2)
- [ ] A register's rows don't name their project: **waiting:** gl-node's
      `RegisterRow` has its own line's keys (`lineMetadata`), not the
      other lines', and the project is on those. Wanted (the maintainer,
      2026-12-16): `RegisterRow.otherLines` (`docs/api-gaps.md`, item 28).
      The row then says *Project: Kitchen remodel* under its account, as
      on the Posted tab, each name a link to its project's page (the
      maintainer, 2026-12-18). Shipped in 0.11.0

## Part 6: several at once

- [ ] *Set project* for the transactions ticked in *Transactions*:
      **waiting:** gl-node 0.11.0 (the maintainer, 2026-12-16), so the
      ticked entries change as one batch, all or none, with one undo
      (`changeTransactions`, `undoBatch`; `transactions(txids)` reads
      them first), not as up to 100 edits each on its own. Built on main,
      not tagged yet (`docs/api-gaps.md`, *Batch edits*)

## Proof

- [x] bun test: the records folded, the id from a name (any script, taken,
      cut), the name's refusals, what a change writes, the filters
- [x] Playwright (`projects.spec.ts`): from the menu, two projects added,
      one renamed and completed, and the records in the books after each;
      nothing changed writes nothing; the filters after a reload; a key
      that only reads. Budget: one request; 236.0 KB first-load JavaScript
- [x] Part 2. bun test: a line's project (its own, the entry's), the
      choices, a pasted name; what the form sends, a reversal's lines, the
      CSV both ways; an edit's lines to the form and back, the entry's key
      moved to the lines, a fixed line left alone. Playwright
      (`project-lines.spec.ts`): no column without projects; a project
      saved on its line, in the window, and counted by gl-node's
      `groupedIncomeStatement`; *+ Add new*; *Save and Reverse*; an edit
      that changes and clears; *Reverse*; a read key; an entry-level key.
      Income and expense lines only (2026-12-16): the box greyed elsewhere,
      a bank account clearing the line's project, a saved one kept.
      The form still asks once; 239.2 KB first-load JavaScript
- [x] Part 3. bun test: the report's columns (by name, an unknown id, *No
      project* with nothing, one chosen, none, over 118), each column's
      own totals and gl-node's net, a rounded column, the box's choices;
      the page's figures (sums per currency, rounded, the address a name
      leads to); a drill-down's lines by project (own, the entry's, an
      empty own, none) and its smaller pages; `lineProject` with an empty
      own value. Playwright (`by-project.spec.ts`), on books worked by
      hand: the year's table cell by cell from one request; one project,
      kept through a reload, another period, a project with nothing; the
      drill-downs (seven accounts in one request gl-node accepts, the
      entry's project, *No project*, *Total*); the Projects page's
      figures from exactly two requests, another period, From after To,
      and the link into the report. Budgets: the report one request,
      238.7 KB; the Projects page two requests
- [x] Part 4. bun test: a draft's project through a change of category,
      what a row is sent as with and without one, a split line's keys, the
      starting line and what counts as typed. Playwright
      (`bank-projects.spec.ts`, Plaid's sandbox): the box greyed until the
      category is income or an expense, a completed project not offered,
      cleared by a bank category, kept through a reload, booked on the
      category's line from the row and from several ticked, and counted by
      gl-node's `groupedIncomeStatement`; the split window's column, a
      bank line greyed, *+ Add new* over the window, each line booked in
      its own. Bank transactions still asks once; 240.1 KB
- [x] Part 5. bun test: what a row sends with a project (one account, a
      split's lines, one saved on a line that takes none); an edited row's
      project shown, changed, cleared, in a split, from the entry itself,
      a bank line's own only, and counted as a change; a Posted row's
      projects. Playwright (`register-projects.spec.ts`): no box without a
      project; greyed until the account is income or an expense, a
      completed one not offered, cleared by a bank account, saved on the
      account's line, the next row blank; a split from the row, *+ Add
      new* on a line, each line booked in its own and counted by gl-node's
      `groupedIncomeStatement`; an edit that changes, clears, changes a
      split line, and moves the entry's own to the lines.
      `bank-projects.spec.ts`: the Posted tab's *Project:* and
      *Projects:*. The register 242.2 KB, Bank transactions 240.2 KB
