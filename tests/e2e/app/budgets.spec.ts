import { expect, type Locator, type Page } from "@playwright/test";

import { bankCompany } from "@tests/e2e/bank-companies";
import { createCompanyOnNode, grantKey, seedCompanies, test, type TestCompany } from "@tests/e2e/companies";
import { seededCompany } from "@tests/e2e/seeded-books";
import { runningGlNode } from "@tests/e2e/settings";

// The performance budgets (the performance skill, section 6), per screen:
// - at most one request to gl-node when the screen opens (no waterfalls); Home has two, sent together;
// - its content shows within LOAD_BUDGET_MILLISECONDS;
// - LCP (the largest content painted) within LCP_BUDGET_MILLISECONDS;
// - CLS (how much the layout jumps while loading) within CLS_BUDGET.
// The time limits are loose on purpose: a busy machine must not fail them,
// a screen that got several times slower must. Every new screen is added
// to SCREENS; from step 4 the data screens open on a large test ledger.

const LOAD_BUDGET_MILLISECONDS = 2000;
const LCP_BUDGET_MILLISECONDS = 1500;
const CLS_BUDGET = 0.05;

type Screen = {
  name: string;
  /** The address, or how to find it in the company it opens on (before anything is measured). */
  path: string | ((company: TestCompany) => Promise<string>);
  signedIn: boolean;
  /** Visible once the screen shows its content. */
  ready: (page: Page) => Locator;
  maximumGlNodeRequests: number;
  /** A data screen opens on the large seeded company (10,000 entries); others on an empty one. */
  largeBooks?: boolean;
  /** The role of the large company's key the screen is opened with, when reading isn't enough (`me` hides the rest). */
  role?: "WRITE" | "ADMIN";
  /** A company of its own, or null to skip the screen (the bank screen needs Plaid's sandbox). */
  company?: () => TestCompany | null;
};

const SCREENS: Screen[] = [
  { name: "sign-in", path: "/sign-in", signedIn: false, ready: (page) => page.getByRole("heading", { name: "Welcome back" }), maximumGlNodeRequests: 0 },
  {
    name: "create a company",
    path: "/create-company",
    signedIn: false,
    ready: (page) => page.getByRole("heading", { name: "Create your company" }),
    maximumGlNodeRequests: 0
  },
  {
    name: "Home",
    path: "/",
    signedIn: true,
    largeBooks: true,
    // Both answers in: the cash chart has a request of its own (docs/parity/home.md). These accounts have no type, so none is cash.
    ready: (page) => page.getByRole("main").filter({ hasText: "Net profit" }).getByText("No cash yet."),
    maximumGlNodeRequests: 2
  },
  {
    name: "standard reports",
    path: "/app/reports",
    signedIn: true,
    ready: (page) => page.getByRole("heading", { name: "Standard Reports" }),
    maximumGlNodeRequests: 0
  },
  {
    name: "the profit and loss",
    path: "/app/reports/profit-loss",
    signedIn: true,
    largeBooks: true,
    ready: (page) => page.getByRole("cell", { name: "Net Operating Income" }),
    maximumGlNodeRequests: 1
  },
  {
    name: "the balance sheet",
    path: "/app/reports/balance-sheet",
    signedIn: true,
    largeBooks: true,
    ready: (page) => page.getByRole("cell", { name: "Total for Liabilities and Equity" }),
    maximumGlNodeRequests: 1
  },
  {
    name: "the statement of cash flows",
    path: "/app/reports/cash-flows",
    signedIn: true,
    largeBooks: true,
    ready: (page) => page.getByRole("cell", { name: "Cash at end of period" }),
    maximumGlNodeRequests: 1
  },
  {
    // The period's lines of both roots and its income statement in one request, on the 10,000-entry company.
    // Its last row, found by CSS: naming the year's thousands of cells by role takes Playwright seconds itself.
    name: "the p&l detail",
    path: "/app/reports/pl-detail",
    signedIn: true,
    largeBooks: true,
    ready: (page) => page.locator("tbody td", { hasText: /^Net Income$/ }),
    maximumGlNodeRequests: 1
  },
  {
    // Over a hundred payees on the 10,000-entry company, every one closed.
    name: "by payee",
    path: "/app/reports/by-payee",
    signedIn: true,
    largeBooks: true,
    ready: (page) => page.getByRole("cell", { name: "Net Income" }),
    maximumGlNodeRequests: 1
  },
  {
    // The 10,000-entry company has no projects: *No project* and *Total*.
    name: "by project",
    path: "/app/reports/by-project",
    signedIn: true,
    largeBooks: true,
    ready: (page) => page.getByRole("cell", { name: "Net Income" }),
    maximumGlNodeRequests: 1
  },
  {
    name: "the chart of accounts",
    path: "/app/chart-of-accounts",
    signedIn: true,
    largeBooks: true,
    ready: (page) => page.getByRole("cell", { name: "Checking", exact: true }),
    maximumGlNodeRequests: 1
  },
  {
    // The page and the latest line (Ending Balance) in one request, on the 10,000-entry company.
    name: "the register",
    path: "/app/register?account=Assets%3ABank%3AChecking",
    signedIn: true,
    largeBooks: true,
    ready: (page) => page.getByRole("button", { name: /: open this transaction$/ }).first(),
    maximumGlNodeRequests: 1
  },
  {
    name: "the transactions",
    path: "/app/transactions",
    signedIn: true,
    largeBooks: true,
    ready: (page) => page.getByRole("navigation", { name: "Pages" }),
    maximumGlNodeRequests: 1
  },
  {
    name: "the deleted transactions",
    path: "/app/transactions?show=deleted",
    signedIn: true,
    largeBooks: true,
    ready: (page) => page.getByText("No deleted transactions."),
    maximumGlNodeRequests: 1
  },
  {
    name: "the journal entry form",
    path: "/app/journal",
    signedIn: true,
    largeBooks: true,
    role: "WRITE",
    ready: (page) => page.getByLabel("Line 1 account"),
    maximumGlNodeRequests: 1
  },
  {
    // The entry, whether it's still current, and the accounts, in one request (docs/parity/editing.md, part 2).
    name: "editing a transaction",
    path: async (opened) => `/app/journal?edit=${await latestTxid(opened)}`,
    signedIn: true,
    largeBooks: true,
    role: "WRITE",
    ready: (page) => page.getByLabel("Line 1 account"),
    maximumGlNodeRequests: 1
  },
  {
    name: "bank transactions",
    path: "/app/banking",
    signedIn: true,
    // A node without a company's bank feed leaves the screen out, so it's measured on a company with Plaid's
    // sandbox, with a read key: `me` says it may not read the inbox, so the screen asks without it.
    company: () => bankCompany("bank-roles")?.reader ?? null,
    ready: (page) => page.getByRole("listitem").first().or(page.getByText("Connect your bank to bring in its transactions.")),
    maximumGlNodeRequests: 1
  },
  {
    // Its names and statuses, and the figures' own request sent with theirs (the maintainer's exception, docs/parity/projects.md); the large company has none.
    name: "projects",
    path: "/app/projects",
    signedIn: true,
    largeBooks: true,
    ready: (page) => page.getByText("No projects yet."),
    maximumGlNodeRequests: 2
  },
  {
    name: "manage users",
    path: "/settings/users",
    signedIn: true,
    largeBooks: true,
    role: "ADMIN",
    ready: (page) => page.getByRole("cell", { name: "E2E ADMIN (you)", exact: true }),
    maximumGlNodeRequests: 1
  },
  {
    name: "node status",
    path: "/settings/node",
    signedIn: true,
    largeBooks: true,
    ready: (page) => page.getByText("This company has no peers."),
    maximumGlNodeRequests: 1
  },
  {
    // `me` once, for the name as the node has it now.
    name: "company settings",
    path: "/settings/company",
    signedIn: true,
    // The company name's row (the fiscal year's says None set too).
    ready: (page) => page.getByText("None set").first(),
    maximumGlNodeRequests: 1
  },
  {
    // Whether the node endpoint is open; the companies wait for the operator key.
    name: "companies",
    path: "/settings/companies",
    signedIn: true,
    ready: (page) => page.getByLabel("Operator key"),
    maximumGlNodeRequests: 1
  },
  {
    name: "the trial balance",
    path: "/app/reports/trial-balance",
    signedIn: true,
    largeBooks: true,
    ready: (page) => page.getByRole("cell", { name: "Total", exact: true }),
    maximumGlNodeRequests: 1
  }
];

/** The newest entry's txid, asked of gl-node directly. */
async function latestTxid(opened: TestCompany): Promise<string> {
  const response = await fetch(`${opened.nodeUrl}/ledgers/${opened.ledgerName}/graphql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": opened.key },
    body: JSON.stringify({ query: "{ journal(limit: 1) { txid } }" })
  });
  const body = (await response.json()) as { data: { journal: { txid: string }[] } };
  return body.data.journal[0].txid;
}

type PaintMeasures = { largestContentfulPaint: number; cumulativeLayoutShift: number };

/** Collects LCP and CLS from the first moment of every page. */
async function observePaint(page: Page) {
  await page.addInitScript(() => {
    const measures = { largestContentfulPaint: 0, cumulativeLayoutShift: 0 };
    (window as unknown as { budgetMeasures: typeof measures }).budgetMeasures = measures;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) measures.largestContentfulPaint = entry.startTime;
    }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as Array<PerformanceEntry & { value: number; hadRecentInput: boolean }>) {
        if (!entry.hadRecentInput) measures.cumulativeLayoutShift += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
}

let company: TestCompany;

// One key of each role on a company, granted once: the budgets measure the screens, not the grants.
const roleKeys = new Map<string, Promise<TestCompany>>();
function keyOf(of: TestCompany, role: "WRITE" | "ADMIN"): Promise<TestCompany> {
  const known = `${of.ledgerName}|${role}`;
  if (!roleKeys.has(known)) roleKeys.set(known, grantKey(of, role));
  return roleKeys.get(known) as Promise<TestCompany>;
}

test.beforeAll(async () => {
  company = await createCompanyOnNode({ role: "READ" });
});

for (const screen of SCREENS) {
  test(`${screen.name} stays within its budgets`, async ({ page }, testInfo) => {
    let opened: TestCompany | null = screen.largeBooks ? seededCompany("large") : company;
    if (screen.company) opened = screen.company();
    test.skip(opened === null, "needs Plaid's sandbox credentials (E2E_PLAID_CLIENT_ID, E2E_PLAID_SECRET)");
    if (opened && screen.role) opened = await keyOf(opened, screen.role);
    if (screen.signedIn && opened) await seedCompanies(page, [opened]);
    const path = typeof screen.path === "string" ? screen.path : await screen.path(opened as TestCompany);
    await observePaint(page);

    const node = runningGlNode();
    const glNodeRequests: string[] = [];
    page.on("request", (request) => {
      if (request.url().startsWith(node.url) && request.method() !== "OPTIONS") glNodeRequests.push(request.url());
    });

    const started = Date.now();
    await page.goto(path);
    await expect(screen.ready(page)).toBeVisible();
    const loadMilliseconds = Date.now() - started;
    await page.waitForLoadState("networkidle");

    const measures = await page.evaluate(() => (window as unknown as { budgetMeasures: PaintMeasures }).budgetMeasures);
    testInfo.annotations.push({
      type: "budget",
      description: `load ${loadMilliseconds} ms, LCP ${Math.round(measures.largestContentfulPaint)} ms, CLS ${measures.cumulativeLayoutShift.toFixed(3)}, ${glNodeRequests.length} gl-node request(s)`
    });

    expect(glNodeRequests.length, `requests to gl-node: ${glNodeRequests.join(", ")}`).toBeLessThanOrEqual(screen.maximumGlNodeRequests);
    expect(loadMilliseconds, "time until the content shows").toBeLessThanOrEqual(LOAD_BUDGET_MILLISECONDS);
    expect(measures.largestContentfulPaint, "largest contentful paint").toBeLessThanOrEqual(LCP_BUDGET_MILLISECONDS);
    expect(measures.cumulativeLayoutShift, "cumulative layout shift").toBeLessThanOrEqual(CLS_BUDGET);
  });
}
