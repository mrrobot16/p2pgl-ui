import { readCompanyState } from "@/lib/companies/company-store";

/**
 * The pages whose last address the tab remembers (docs/parity/app-shell.md,
 * *coming back to a page as it was left*): each keeps its filters in its
 * address, and the ways in that name none open it as it was left.
 */
export const REMEMBERED_PATHS: readonly string[] = [
  "/app/transactions",
  "/app/register",
  "/app/banking",
  "/app/chart-of-accounts",
  "/app/projects",
  "/app/reports/profit-loss",
  "/app/reports/balance-sheet",
  "/app/reports/cash-flows",
  "/app/reports/trial-balance",
  "/app/reports/pl-detail",
  "/app/reports/by-payee",
  "/app/reports/by-project"
];

/** Where the tab keeps them: per company, then per page, the query it was left with. */
export const ADDRESSES_STORAGE_KEY = "newgl:page-addresses";

export type RememberedAddresses = Readonly<Record<string, Readonly<Record<string, string>>>>;

// A page known by one of its filters (a register by its account): a link naming that one comes back as it was left; another is opened fresh.
const NAMED_BY: Readonly<Record<string, string>> = { "/app/register": "account" };

// An entry opened over a list, or one Home asked to start, isn't part of how the list was left.
const LEFT_OUT = ["txid", "new"];

/** A path as the router names it: no trailing slash, no `.html` (the static export's files). */
export function pagePath(path: string): string {
  return path.replace(/\.html$/, "").replace(/\/+$/, "") || "/";
}

/** `addresses` with `path`'s query kept for `company`; unchanged for a page that isn't remembered. */
export function withAddress(addresses: RememberedAddresses, company: string, path: string, query: string): RememberedAddresses {
  const page = pagePath(path);
  if (!REMEMBERED_PATHS.includes(page)) return addresses;
  const parameters = new URLSearchParams(query);
  for (const name of LEFT_OUT) parameters.delete(name);
  return { ...addresses, [company]: { ...addresses[company], [page]: parameters.toString() } };
}

/**
 * Where a link to `href` goes: the page as `company` left it when the link
 * names no filters, or names only the one the page is known by and it's the
 * same; else `href` itself.
 */
export function addressFor(addresses: RememberedAddresses, company: string, href: string): string {
  const [path, query = ""] = href.split("?");
  const page = pagePath(path);
  const kept = addresses[company]?.[page];
  if (kept === undefined) return href;
  const asked = new URLSearchParams(query);
  const namedBy = NAMED_BY[page];
  const sameNamed = namedBy !== undefined && [...asked.keys()].every((name) => name === namedBy) && asked.get(namedBy) === new URLSearchParams(kept).get(namedBy);
  if (query !== "" && !sameNamed) return href;
  return kept === "" ? path : `${path}?${kept}`;
}

function readAddresses(): RememberedAddresses {
  try {
    const stored: unknown = JSON.parse(window.sessionStorage.getItem(ADDRESSES_STORAGE_KEY) ?? "{}");
    return typeof stored === "object" && stored !== null ? (stored as RememberedAddresses) : {};
  } catch {
    return {};
  }
}

function activeIdentifier(): string | null {
  return readCompanyState(window.sessionStorage).activeIdentifier;
}

/** Remembers the address a page shows, for the active company, in this tab. */
export function rememberAddress(path: string, query: string): void {
  const company = activeIdentifier();
  if (company === null) return;
  const next = withAddress(readAddresses(), company, path, query);
  try {
    window.sessionStorage.setItem(ADDRESSES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage refused (full, or turned off): the page opens fresh next time.
  }
}

/** Where a link to `href` goes in this tab (`addressFor`). */
export function rememberedAddress(href: string): string {
  const company = activeIdentifier();
  return company === null ? href : addressFor(readAddresses(), company, href);
}
