import { APP_CATEGORIES, RAIL_LINKS, SETTINGS_GROUPS, SETTINGS_LINK, type AppCategory, type RailLink } from "@/lib/navigation/apps";

/**
 * The root fields each page's first request needs (docs/parity/me.md): a
 * key whose `allowedFields` lists none of them doesn't see the page. A page
 * not listed here is open to every key (Settings › Node › Companies uses
 * the operator key typed there).
 */
const PAGE_FIELDS: ReadonlyArray<{ path: string; anyOf: readonly string[]; refusal?: string }> = [
  { path: "/app/reports", anyOf: ["trialBalance", "balanceSheet", "incomeStatement"] },
  // Any key reads the banks; they're left out only where this node doesn't
  // hold the company's bank feed, so it's the node, not the key.
  { path: "/app/banking", anyOf: ["connectedBanks"], refusal: "Bank connections aren't set up on this node." },
  { path: "/app/chart-of-accounts", anyOf: ["accounts"] },
  { path: "/app/transactions", anyOf: ["journal"] },
  { path: "/app/projects", anyOf: ["records"] },
  { path: "/app/register", anyOf: ["register"] },
  { path: "/app/journal", anyOf: ["appendTransaction"] },
  { path: "/settings/users", anyOf: ["accessList"] },
  { path: "/settings/node", anyOf: ["health"] }
];

/**
 * Whether a key may open a page: `allowedFields` from `me`, or null with no
 * company open (the UI kit's samples), where every page shows.
 */
export function pageAllowed(href: string, allowedFields: readonly string[] | null): boolean {
  return pageRefusal(href, allowedFields) === null;
}

/** What a page the key may not open says in its place; null when it may. */
export function pageRefusal(href: string, allowedFields: readonly string[] | null): string | null {
  if (allowedFields === null) return null;
  const path = href.split("?")[0];
  const rule = PAGE_FIELDS.find((candidate) => path === candidate.path || path.startsWith(`${candidate.path}/`));
  if (!rule || rule.anyOf.some((field) => allowedFields.includes(field))) return null;
  return rule.refusal ?? "Your key can't open this page.";
}

export type ShownNavigation = {
  railLinks: RailLink[];
  categories: AppCategory[];
  settingsGroups: AppCategory[];
  settingsLink: RailLink | null;
  /** Where `/app` and a page the key can't open send it: the first page it can. */
  firstPage: { label: string; href: string } | null;
};

function shownItems(groups: AppCategory[], allowedFields: readonly string[] | null): AppCategory[] {
  return groups.map((group) => ({ ...group, items: group.items.filter((item) => pageAllowed(item.href, allowedFields)) })).filter((group) => group.items.length > 0);
}

/** The navigation a key sees: only the pages it may open. */
export function shownNavigation(allowedFields: readonly string[] | null): ShownNavigation {
  const categories = shownItems(APP_CATEGORIES, allowedFields);
  const settingsGroups = shownItems(SETTINGS_GROUPS, allowedFields);
  const firstSettingsPage = settingsGroups[0]?.items[0];
  const firstAppPage = categories[0]?.items[0];
  const railLinks = RAIL_LINKS.filter((link) => pageAllowed(link.href, allowedFields));
  const firstPage = firstAppPage ?? railLinks[0] ?? firstSettingsPage ?? null;
  return {
    railLinks,
    categories,
    settingsGroups,
    settingsLink: SETTINGS_LINK && firstSettingsPage ? { ...SETTINGS_LINK, href: firstSettingsPage.href } : null,
    firstPage: firstPage ? { label: firstPage.label, href: firstPage.href } : null
  };
}
