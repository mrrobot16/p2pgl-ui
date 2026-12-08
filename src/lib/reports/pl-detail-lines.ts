import { PlDetailLinesFragmentDoc, PlDetailMoreDocument, type PlDetailLinesFragment, type PlDetailMoreQuery } from "@/graphql/generated/ledger/pl-detail";
import type { LedgerSend } from "@/lib/gl-node/use-ledger-load";
import type { IsoDate } from "@/lib/reports/dates";

/** A line of the report: one posting to an income or expense account, as `registerPage` sends it. */
export type DetailLine = PlDetailLinesFragment["rows"][number];

/** The two roots the report asks for, each with the accounts under it. */
export type DetailRoot = "Income" | "Expenses";

export const DETAIL_ROOTS: readonly DetailRoot[] = ["Income", "Expenses"];

/** Each root's lines, in gl-node's order (by account in tree order, oldest first within each). */
export type DetailLines = Record<DetailRoot, DetailLine[]>;

// gl-node's request budget (GRAPHQL_MAXIMUM_COMPLEXITY), what a report weighs
// (HEAVY_RESOLVER_COMPLEXITY, `incomeStatement` and `accounts` whatever their selection), the
// most rows a page takes (MAXIMUM_JOURNAL_LIMIT) and the rows each unit of
// a page's weight pays for (JOURNAL_ROWS_PER_WEIGHT_UNIT).
const REQUEST_BUDGET = 4096;
const REPORT_WEIGHT = 512;
const MOST_ROWS = 10_000;
const ROWS_PER_UNIT = 100;

/**
 * A selection's weight as gl-node counts it: each field 1, with its own
 * fields on top (async-graphql's default). Read from the fragment's text,
 * which asks for no arguments, aliases or directives, so every name in its
 * braces is a field.
 */
export function selectionWeight(fragment: string): number {
  return fragment.slice(fragment.indexOf("{") + 1).match(/[_A-Za-z][_0-9A-Za-z]*/g)?.length ?? 0;
}

/**
 * The most lines a page can ask for within `budget`: gl-node weighs a
 * page `max(512, limit ÷ 100 × (the selection's weight + 1))` and refuses
 * a request over 4,096 whole, so a page asks for no more than it allows,
 * and never more than 10,000.
 */
export function linesWithin(budget: number, weight: number): number {
  return Math.min(MOST_ROWS, Math.max(ROWS_PER_UNIT, Math.floor(budget / (weight + 1)) * ROWS_PER_UNIT));
}

const LINES_WEIGHT = selectionWeight(PlDetailLinesFragmentDoc.toString());

/** Lines per root in the first request: two pages beside `incomeStatement` and `accounts`. */
export const FIRST_LIMIT = linesWithin((REQUEST_BUDGET - 2 * REPORT_WEIGHT) / DETAIL_ROOTS.length, LINES_WEIGHT);

/** Lines per page after that: one page to a request. */
export const MORE_LIMIT = linesWithin(REQUEST_BUDGET, LINES_WEIGHT);

/** A page still to ask for: a root's lines from `offset`. */
export type MorePage = { root: DetailRoot; offset: number; limit: number };

/** The pages after the first that reach `total`, for each root the first request didn't finish. */
export function morePages(first: Record<DetailRoot, { loaded: number; total: number }>): MorePage[] {
  return DETAIL_ROOTS.flatMap((root) => {
    const pages: MorePage[] = [];
    for (let offset = first[root].loaded; offset < first[root].total; offset += MORE_LIMIT) pages.push({ root, offset, limit: MORE_LIMIT });
    return pages;
  });
}

/** What the next lines are asked with: the period's ends and the pages. */
export type MoreLinesAsked = { from: IsoDate; to: IsoDate; pages: MorePage[] };

/**
 * The lines after the first request's, every page sent together, one to a
 * request; each root's in order. Nothing when there are no more pages.
 */
export async function loadMoreLines(send: LedgerSend, asked: string): Promise<DetailLines> {
  const { from, to, pages } = JSON.parse(asked) as MoreLinesAsked;
  const lines: DetailLines = { Income: [], Expenses: [] };
  if (pages.length === 0) return lines;
  const answers = (await send(pages.map((page) => ({ operation: PlDetailMoreDocument.toString(), variables: { account: page.root, from, to, limit: page.limit, offset: page.offset } })))) as PlDetailMoreQuery[];
  answers.forEach((answer, index) => lines[pages[index].root].push(...answer.registerPage.rows));
  return lines;
}
