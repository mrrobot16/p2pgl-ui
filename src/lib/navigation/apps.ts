import { Activity, Banknote, BookOpen, Building, Building2, Database, FolderKanban, Home, Landmark, ListOrdered, Server, Settings2, Users, type LucideIcon } from "lucide-react";

/** A rail item that is a plain link (Home, Reports, Settings in the old app). */
export type RailLink = {
  identifier: string;
  label: string;
  href: string;
  icon: LucideIcon;
  /** The path prefix that marks it active. */
  activePathPrefix: string;
};

/** The rail's plain links above the categories, only those that are backed. */
export const RAIL_LINKS: RailLink[] = [
  { identifier: "home", label: "Home", href: "/", icon: Home, activePathPrefix: "/" },
  { identifier: "reports", label: "Reports", href: "/app/reports", icon: BookOpen, activePathPrefix: "/app/reports" }
];

/** The bottom-pinned Settings link (the old app's), to the first settings page. */
export const SETTINGS_LINK: RailLink | null = { identifier: "settings", label: "Settings", href: "/settings/users", icon: Settings2, activePathPrefix: "/settings" };

/** Where the logo goes: Home. */
export const LOGO_HREF = "/";

export function isRailLinkActive(link: RailLink, pathname: string): boolean {
  return pathname === link.activePathPrefix || pathname.startsWith(`${link.activePathPrefix}/`);
}

export type AppNavigationItem = {
  label: string;
  href: string;
  icon: LucideIcon;
};

export type AppCategory = {
  identifier: string;
  label: string;
  /** The shorter label under the rail icon, for categories on the rail. */
  railLabel?: string;
  icon: LucideIcon;
  items: AppNavigationItem[];
};

/**
 * The app categories, in the old app's order, each listing only the pages
 * that are built and backed by gl-node (nothing on screen is a stub). A
 * category with no items is not shown anywhere. Each area adds its items
 * here as it is built: Accounting gets Bank Transactions and Chart of
 * Accounts in steps 5 and 6 (docs/plan.md).
 */
export const APP_CATEGORIES: AppCategory[] = [
  {
    identifier: "accounting",
    label: "Accounting",
    railLabel: "Accounting",
    icon: Landmark,
    items: [
      { label: "Bank Transactions", href: "/app/banking", icon: Banknote },
      { label: "Chart of Accounts", href: "/app/chart-of-accounts", icon: Building2 },
      { label: "Transactions", href: "/app/transactions", icon: ListOrdered },
      { label: "Projects", href: "/app/projects", icon: FolderKanban }
    ]
  }
];

/** The categories that have at least one page. */
export function visibleCategories(categories: AppCategory[] = APP_CATEGORIES): AppCategory[] {
  return categories.filter((category) => category.items.length > 0);
}

/** Categories placed directly on the rail, in rail order (the old app: Accounting, Expenses, Sales). */
export const RAIL_CATEGORY_IDENTIFIERS: readonly string[] = ["accounting"];

/**
 * Which category the current page belongs to, for the rail's active state:
 * a page listed in a category, or a page under one (a longer path that
 * starts with a listed item's path); the longest such match wins. Null for
 * pages outside every category.
 */
export function activeCategoryIdentifier(pathname: string, categories: AppCategory[] = APP_CATEGORIES): string | null {
  let bestIdentifier: string | null = null;
  let bestLength = -1;
  for (const category of categories) {
    for (const item of category.items) {
      const itemPath = item.href.split("?")[0];
      const matches = pathname === itemPath || pathname.startsWith(`${itemPath}/`);
      if (matches && itemPath.length > bestLength) {
        bestIdentifier = category.identifier;
        bestLength = itemPath.length;
      }
    }
  }
  return bestIdentifier;
}

/** Whether a sub menu item is the current page: its path exactly. */
export function isCurrentItem(item: AppNavigationItem, pathname: string): boolean {
  return pathname === item.href.split("?")[0];
}

/**
 * The settings pages' left menu, in groups, as the old app's: only the
 * pages that are backed (docs/parity/people.md). The first item is where
 * the rail's Settings link and `/settings` go.
 */
export const SETTINGS_GROUPS: AppCategory[] = [
  {
    identifier: "account",
    label: "Account",
    icon: Users,
    items: [{ label: "Manage users", href: "/settings/users", icon: Users }]
  },
  {
    identifier: "company",
    label: "Company",
    icon: Building,
    items: [{ label: "Company", href: "/settings/company", icon: Building }]
  },
  {
    identifier: "books",
    label: "Books",
    icon: Database,
    items: [{ label: "Node status", href: "/settings/node", icon: Activity }]
  },
  {
    identifier: "node",
    label: "Node",
    icon: Server,
    items: [{ label: "Companies", href: "/settings/companies", icon: Building2 }]
  }
];
