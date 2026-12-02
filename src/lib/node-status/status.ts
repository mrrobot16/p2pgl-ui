import type { VerifyBooksQuery } from "@/graphql/generated/ledger/node-status";

export type BooksCheck = VerifyBooksQuery["verify"];

const COUNT = new Intl.NumberFormat("en-US");

/** gl-node's status word as the page shows it: *OK* for `ok`, any other as it comes. */
export function statusWord(status: string): string {
  return status.toLowerCase() === "ok" ? "OK" : status;
}

function plural(count: number, one: string, many: string): string {
  return `${COUNT.format(count)} ${count === 1 ? one : many}`;
}

/** The structure's line: the books check out, or how many problems (the maintainer's wording, 2026-11-29). */
export function structureLine(check: Pick<BooksCheck, "ok" | "nodesChecked" | "errors" | "truncated">): string {
  if (check.ok) return `The books check out: ${plural(check.nodesChecked, "record", "records")} checked.`;
  return `${plural(check.errors.length + check.truncated, "problem", "problems")} found`;
}

/** *N more not listed*, when gl-node cut the list off; null when it's whole. */
export function truncatedLine(truncated: number): string | null {
  return truncated > 0 ? `${COUNT.format(truncated)} more not listed` : null;
}

export function assertionsLine(report: Pick<BooksCheck["balanceAssertions"], "evaluated" | "passed">): string {
  return `Balance assertions: ${COUNT.format(report.passed)} of ${COUNT.format(report.evaluated)} hold`;
}

/** The quarantine's line, or null when nothing is held aside. */
export function quarantineLine(total: number): string | null {
  return total > 0 ? `Quarantined: ${plural(total, "record", "records")} held aside, not in the books` : null;
}

export function unreadableLine(blocks: number): string | null {
  return blocks > 0 ? `Unreadable blocks: ${COUNT.format(blocks)}` : null;
}
