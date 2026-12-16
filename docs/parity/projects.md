# Projects

Status: decided with the maintainer, 2026-12-15. Parts 1 and 2 built the
same day.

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

- [ ] *Profit and Loss by Project*: the Profit and Loss with a column per
      project, then *No project* and *Total*
- [ ] A *Project* box: *All projects* or one
- [ ] On the Projects page: *Income*, *Expenses* and *Profit*, filled in
      after the names show (a second request, the maintainer's exception to
      one per screen), for all dates unless *Report period* is changed; a
      project's name opens the report on it, for the same period

## Part 4: in Bank transactions

- [ ] A *Project* box in a pending transaction's details, and a *Project*
      column in the *Split* window

## Part 5: in the register

- [ ] A *Project* box on the row for adding or editing, and a column in its
      split lines

## Part 6: several at once

- [ ] *Set project* for the transactions ticked in *Transactions*, each
      saved as an edit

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
