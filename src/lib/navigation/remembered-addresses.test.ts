import { describe, expect, test } from "bun:test";

import { addressFor, pagePath, withAddress, type RememberedAddresses } from "@/lib/navigation/remembered-addresses";

const COMPANY = "http://node.test|books";

describe("withAddress", () => {
  test("keeps a remembered page's query per company", () => {
    const addresses = withAddress({}, COMPANY, "/app/transactions", "reportPeriod=all_dates&search=rent&page=3");
    expect(addresses).toEqual({ [COMPANY]: { "/app/transactions": "reportPeriod=all_dates&search=rent&page=3" } });
    expect(withAddress(addresses, "other", "/app/transactions", "page=2")[COMPANY]).toEqual(addresses[COMPANY]);
  });

  test("leaves an open entry out", () => {
    expect(withAddress({}, COMPANY, "/app/register", "account=Assets%3ABank&txid=abc")[COMPANY]["/app/register"]).toBe("account=Assets%3ABank");
  });

  test("ignores pages it doesn't remember, and reads the export's file names", () => {
    expect(withAddress({}, COMPANY, "/app/journal", "")).toEqual({});
    expect(withAddress({}, COMPANY, "/app/banking.html", "account=A")[COMPANY]).toEqual({ "/app/banking": "account=A" });
    expect(pagePath("/app/banking/")).toBe("/app/banking");
  });

  test("remembers a page left with its defaults as such", () => {
    const addresses = withAddress(withAddress({}, COMPANY, "/app/transactions", "page=2"), COMPANY, "/app/transactions", "");
    expect(addressFor(addresses, COMPANY, "/app/transactions")).toBe("/app/transactions");
  });
});

describe("addressFor", () => {
  const addresses: RememberedAddresses = {
    [COMPANY]: { "/app/transactions": "search=rent&page=2", "/app/register": "account=Assets%3ABank&reportPeriod=all_dates&page=4", "/app/reports/pl-detail": "account=Expenses" }
  };

  test("a link that names no filters opens the page as it was left", () => {
    expect(addressFor(addresses, COMPANY, "/app/transactions")).toBe("/app/transactions?search=rent&page=2");
  });

  test("nothing remembered, or another company: the link as it is", () => {
    expect(addressFor(addresses, COMPANY, "/app/banking")).toBe("/app/banking");
    expect(addressFor(addresses, "other", "/app/transactions")).toBe("/app/transactions");
  });

  test("a link with filters of its own opens as it says", () => {
    expect(addressFor(addresses, COMPANY, "/app/transactions?reportPeriod=this_month")).toBe("/app/transactions?reportPeriod=this_month");
    expect(addressFor(addresses, COMPANY, "/app/reports/pl-detail?account=Income")).toBe("/app/reports/pl-detail?account=Income");
  });

  test("a register link brings its dates and page back only for the account last shown", () => {
    expect(addressFor(addresses, COMPANY, "/app/register?account=Assets%3ABank")).toBe("/app/register?account=Assets%3ABank&reportPeriod=all_dates&page=4");
    expect(addressFor(addresses, COMPANY, "/app/register?account=Assets%3ACash")).toBe("/app/register?account=Assets%3ACash");
    expect(addressFor(addresses, COMPANY, "/app/register?account=Assets%3ABank&reportPeriod=this_month")).toBe("/app/register?account=Assets%3ABank&reportPeriod=this_month");
  });
});
