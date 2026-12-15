# Projects

Status: decided with the maintainer, 2026-12-15. Part 1 built the same day.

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
- [ ] A line carries its project as `ui-dim-project: "<id>"`, each line its
      own (the maintainer)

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

- [ ] A *Project* column on the lines, adding and editing; completed
      projects aren't offered, but stay on entries that have one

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
