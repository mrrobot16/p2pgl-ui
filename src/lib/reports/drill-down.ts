import type { JournalEntryFragment } from "@/graphql/generated/ledger/drill-down";
import { amountsAreZero, type Amount, type Amounts } from "@/lib/money/amounts";
import { lineProject } from "@/lib/projects/projects";
import type { AccountTreeNode } from "@/lib/reports/account-tree";
import { entryReference } from "@/lib/transactions/entry-metadata";

/**
 * Entries asked for per account and request. A journal page costs what a
 * report costs (512) up to 3,900 rows with the drill's fields
 * (`journal_complexity`: rows / 100 × (1 + the fields' 12) = 507), so a
 * page this size is the most one costs nothing extra, and seven fit in a
 * request's 4,096; an account with more is asked again from where its page
 * ended.
 */
export const JOURNAL_PAGE_SIZE = 3900;

/**
 * The same with each line's own keys, three more fields
 * (`JournalEntryWithLineKeys`): 3,200 rows / 100 × (1 + 15) = 512.
 */
export const LINE_KEYS_PAGE_SIZE = 3200;

/** An entry as a drill-down reads it; its lines carry their own keys only when a project's entries are asked for. */
export type DrillJournalEntry = Omit<JournalEntryFragment, "postings"> & {
  postings: readonly (JournalEntryFragment["postings"][number] & { metadata?: readonly { key: string; value: string }[] })[];
};

/** An account in a drill-down: its full name, how it's titled, and the report's own figure for it. */
export type DrillAccount = { name: string; title: string; total: Amounts };

/** One posting to the account: the line the drill-down lists, with its entry's *Ref #* ("" without one). */
export type DrillEntry = { key: string; date: string; description: string; reference: string; amount: Amount };

/**
 * The accounts behind a section's figures in one column, in the table's
 * order: each account with a figure of its own there (a heading the UI
 * draws has none). Its total is the report's figure, never the entries
 * added up (docs/parity/reports.md, Drill-down). Its title is its path of
 * names as the report shows them, from the root (`above`, the parent's).
 */
export function drillAccounts(nodes: readonly AccountTreeNode[], columnIndex: number, above: string | null = null): DrillAccount[] {
  return nodes.flatMap((node) => {
    const own = node.own?.[columnIndex];
    const root = node.name.includes(":") ? node.name.split(":")[0] : null;
    const title = above !== null ? `${above} › ${node.label}` : root !== null ? `${root} › ${node.label}` : node.label;
    const here: DrillAccount[] = own && !amountsAreZero(own) ? [{ name: node.name, title, total: own }] : [];
    return [...here, ...drillAccounts(node.children, columnIndex, title)];
  });
}

/**
 * The account's postings in the journal's entries, newest first (the old
 * app's order; gl-node lists oldest first). One line per posting, as
 * gl-node records them: two postings to the account in one entry are two
 * lines, in the entry's order. The description is the narration, else the payee.
 * With `project`, only the lines gl-node's report counts under it (its id,
 * or null for those with none): a line's own project, else its entry's.
 */
export function drillEntries(account: string, entries: readonly DrillJournalEntry[], project?: string | null): DrillEntry[] {
  return [...entries].reverse().flatMap((entry) =>
    entry.postings.flatMap((posting, index) =>
      posting.account === account && (project === undefined || (lineProject(posting.metadata, entry.metadata) || null) === project)
        ? [{ key: `${entry.txid}:${index}`, date: entry.date, description: entry.narration || entry.payee || "", reference: entryReference(entry.metadata), amount: { number: posting.amount.number, currency: posting.amount.currency } }]
        : []
    )
  );
}

/**
 * The entries of one payee as gl-node's by-payee report groups them: the
 * payee as written, or null for the entries with none or an empty one.
 */
export function entriesOfPayee(entries: readonly DrillJournalEntry[], payee: string | null): DrillJournalEntry[] {
  return entries.filter((entry) => (entry.payee || null) === payee);
}
