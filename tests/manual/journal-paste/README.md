# Journal Entry: Paste Excel samples

Files for trying *Paste Excel* on the Journal Entry form (`/app/journal`)
by hand; no automated test reads them. Open one in Excel or Numbers, select
its cells and copy (a spreadsheet copies with tabs between cells), or open
the `.csv` files as text and copy them as they are. Then click *Paste
Excel* in the form; the browser asks once to read the clipboard.

Each line is Account, Debits, Credits. Accounts are matched by their full
name, any case; a name the company's chart doesn't have leaves that line's
account empty. A first row reading *Account* is skipped.

## Accounts the samples use

The end-to-end tests' small company (`tests/e2e/seeded-books.ts`):
`Assets:Bank`, `Assets:Bank:Checking`, `Liabilities:Card`,
`Income:Sales`, `Expenses:Office:Rent`, `Expenses:Office:Supplies`. In
another company, change the names to accounts from its *Chart of
Accounts*.

## What each should do

| File | After pasting | On saving |
|---|---|---|
| `01-balanced.csv` | 3 lines, totals $540.25 and $540.25 | Saved |
| `02-balanced-tabs.tsv` | The same, as a spreadsheet copies it | Saved |
| `03-no-header.csv` | 2 lines (no header row to skip) | Saved |
| `04-any-case-names.csv` | 2 lines, the accounts found despite their case | Saved |
| `05-money-formatting.tsv` | 2 lines, `$1,000.50` read as 1000.50 | Saved |
| `06-many-lines.tsv` | 19 lines: the form grows past its 8 | Saved, $9,501.75 |
| `07-with-empty-lines.tsv` | The empty row dropped; a 0 line stays until *Clear 0 Value Lines*, which leaves 2 | Saved once cleared; before, *Every line needs a debit or a credit amount.* |
| `08-unbalanced.csv` | Totals $500.10 and $500.00 | *Debits and credits must be equal (difference $0.10).* |
| `09-unknown-account.csv` | Line 1's account empty | *Every line with an amount needs an account.* |
| `10-debit-and-credit-on-one-line.csv` | Line 1 has both | *A line can have a debit or a credit, not both.* |
| `11-not-a-number.csv` | Line 1's debit reads *fifty* | *Amounts are numbers, like 1250.50.* |
| `12-one-line.csv` | 1 line | *A journal entry needs at least two lines.* |

Saving the same sample twice says *This journal entry is already in the
books*: gl-node keeps one copy of an entry with the same content. Change
the memo or the date to write another.

Amounts with a thousands separator paste from a spreadsheet (tabs), not as
comma-separated text: there the separator's comma splits the cell.
