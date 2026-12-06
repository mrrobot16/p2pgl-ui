import { expect, test, type Page, type Route } from "@playwright/test";

import { createCompanyOnNode, grantKey, seedCompanies, type TestCompany } from "@tests/e2e/companies";
import { seededCompany } from "@tests/e2e/seeded-books";

// A request past the node's time limit (docs/parity/app-shell.md, gl-node
// 0.8.0's 504 REQUEST_TIMEOUT). A real one would need a request slower than
// the node allows, so the node's answer is stood in for here, as gl-node
// writes it: status 504, its CORS headers, and its body.

const TIMED_OUT = {
  errors: [
    {
      message: "the request ran past the node's request timeout (http.requestTimeoutSeconds); its work may still be running and a write may still land, so look before trying again, and do not retry at once",
      extensions: { code: "REQUEST_TIMEOUT" }
    }
  ]
};

/** Answers the request as gl-node does when it runs past its time limit, without sending it on. */
async function answerTimedOut(route: Route): Promise<void> {
  const origin = route.request().headers()["origin"] ?? "*";
  await route.fulfill({ status: 504, headers: { "access-control-allow-origin": origin, vary: "Origin" }, contentType: "application/json", body: JSON.stringify(TIMED_OUT) });
}

/** Answers the first request whose text holds `marker` as timed out; the rest go to the node. */
async function timeOutOnce(page: Page, marker: string): Promise<void> {
  let answered = false;
  await page.route(/\/ledgers\/.+\/graphql$/, async (route) => {
    if (!answered && route.request().method() === "POST" && (route.request().postData() ?? "").includes(marker)) {
      answered = true;
      return answerTimedOut(route);
    }
    return route.continue();
  });
}

async function ask(company: TestCompany, query: string): Promise<Record<string, unknown>> {
  const response = await fetch(`${company.nodeUrl}/ledgers/${company.ledgerName}/graphql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": company.key },
    body: JSON.stringify({ query })
  });
  return ((await response.json()) as { data: Record<string, unknown> }).data;
}

test("a report that timed out says to wait, and Try again is usable after 10 seconds", async ({ page }) => {
  await page.clock.install();
  // A key of its own on the small company: gl-node's rate limit counts per key, and the report tests share the seeded one.
  await seedCompanies(page, [await grantKey(seededCompany("small"), "READ", "E2E Timeouts")]);
  await timeOutOnce(page, "incomeStatement");
  await page.goto("/app/reports/profit-loss");
  const alert = page.getByRole("alert").filter({ hasText: "This took longer than the node allows." });
  await expect(alert).toHaveText(/This took longer than the node allows\. It may still be working on it, so wait a moment before trying again\./);
  const retry = alert.getByRole("button", { name: "Try again" });
  // The installed clock runs in real time: stopped here, a busy machine can't move it on behind the test.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 500));
  await expect(retry).toBeDisabled();

  await page.clock.runFor(8_000);
  await expect(retry).toBeDisabled();
  await page.clock.runFor(2_000);
  await expect(retry).toBeEnabled();
  await retry.click();
  await expect(page.getByRole("cell", { name: "Net Income", exact: true })).toBeVisible();
});

test("a write that timed out isn't sent again: the page reads again and says the change may have been saved", async ({ page }) => {
  const company = await createCompanyOnNode();
  await ask(company, 'mutation { openAccount(name: "Expenses:Temporary", date: "2026-01-01", currencies: ["USD"]) }');
  await seedCompanies(page, [company]);
  await timeOutOnce(page, "closeAccount");
  const sent: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().includes("/ledgers/")) sent.push(request.postData() ?? "");
  });
  await page.goto("/app/chart-of-accounts");
  const table = page.getByRole("table");
  await table.getByRole("button", { name: "Actions, Temporary" }).click();
  await page.getByRole("menuitem", { name: "Make inactive" }).click();
  await page.getByRole("dialog", { name: "Make Temporary inactive?" }).getByRole("button", { name: "Make inactive" }).click();

  await expect(page.getByText("The node took too long to answer. Your change may still have been saved: the page now shows what was.")).toBeVisible();
  // The chart is read again after the write, and the write isn't sent a second time.
  await expect.poll(() => sent.slice(sent.findIndex((body) => body.includes("closeAccount")) + 1).some((body) => body.includes("accounts"))).toBe(true);
  expect(sent.filter((body) => body.includes("closeAccount"))).toHaveLength(1);
  // It never reached the node here, so the account is still open, as the page shows.
  await expect(table.getByRole("button", { name: "Actions, Temporary" })).toBeVisible();
});
