import { expect, test, type Locator, type Page } from "@playwright/test";

import { createCompanyOnNode, seedCompanies, type TestCompany } from "@tests/e2e/companies";
import { seededCompany } from "@tests/e2e/seeded-books";
import { runningGlNode } from "@tests/e2e/settings";

// The performance budgets (the performance skill, section 6), per screen:
// - at most one request to gl-node when the screen opens (no waterfalls);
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
  path: string;
  signedIn: boolean;
  /** Visible once the screen shows its content. */
  ready: (page: Page) => Locator;
  maximumGlNodeRequests: number;
  /** A data screen opens on the large seeded company (10,000 entries); others on an empty one. */
  largeBooks?: boolean;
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
    name: "the signed-in shell",
    path: "/",
    signedIn: true,
    ready: (page) => page.getByRole("button", { name: "Choose theme" }),
    maximumGlNodeRequests: 1
  },
  {
    name: "standard reports",
    path: "/reports",
    signedIn: true,
    ready: (page) => page.getByRole("heading", { name: "Standard Reports" }),
    maximumGlNodeRequests: 0
  },
  {
    name: "the profit and loss",
    path: "/reports/profit-loss",
    signedIn: true,
    largeBooks: true,
    ready: (page) => page.getByRole("cell", { name: "Net Operating Income" }),
    maximumGlNodeRequests: 1
  },
  {
    name: "the balance sheet",
    path: "/reports/balance-sheet",
    signedIn: true,
    largeBooks: true,
    ready: (page) => page.getByRole("cell", { name: "Total for Liabilities and Equity" }),
    maximumGlNodeRequests: 1
  },
  {
    name: "the chart of accounts",
    path: "/app/chart-of-accounts",
    signedIn: true,
    largeBooks: true,
    ready: (page) => page.getByRole("cell", { name: "Checking" }),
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
    name: "the journal entry form",
    path: "/app/journal",
    signedIn: true,
    largeBooks: true,
    ready: (page) => page.getByLabel("Line 1 account"),
    maximumGlNodeRequests: 1
  },
  {
    name: "bank transactions",
    path: "/app/banking",
    signedIn: true,
    largeBooks: true,
    ready: (page) => page.getByText("Bank connections aren't set up on this node."),
    // The budget company's key can only read: the screen's request with the inbox is refused, and it asks
    // again without it (until gl-node's `me` says the role first). A write key's is one request (bank-inbox.spec.ts).
    maximumGlNodeRequests: 2
  },
  {
    name: "manage users",
    path: "/settings/users",
    signedIn: true,
    largeBooks: true,
    // The budget company's key can only read: it's told it needs an admin key, after one request.
    ready: (page) => page.getByText("Managing users needs an admin key."),
    maximumGlNodeRequests: 1
  },
  {
    name: "node status",
    path: "/settings/node",
    signedIn: true,
    largeBooks: true,
    ready: (page) => page.getByText("No peers are connected."),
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
    path: "/reports/trial-balance",
    signedIn: true,
    largeBooks: true,
    ready: (page) => page.getByRole("cell", { name: "Total", exact: true }),
    maximumGlNodeRequests: 1
  }
];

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

test.beforeAll(async () => {
  company = await createCompanyOnNode({ role: "READ" });
});

for (const screen of SCREENS) {
  test(`${screen.name} stays within its budgets`, async ({ page }, testInfo) => {
    if (screen.signedIn) await seedCompanies(page, [screen.largeBooks ? seededCompany("large") : company]);
    await observePaint(page);

    const node = runningGlNode();
    const glNodeRequests: string[] = [];
    page.on("request", (request) => {
      if (request.url().startsWith(node.url) && request.method() !== "OPTIONS") glNodeRequests.push(request.url());
    });

    const started = Date.now();
    await page.goto(screen.path);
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
