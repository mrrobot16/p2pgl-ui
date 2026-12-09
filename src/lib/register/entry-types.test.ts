import { expect, test } from "bun:test";

import { quickAddTypes } from "@/lib/register/entry-types";

const account = (name: string, type?: string) => ({ name, metadata: type ? [{ key: "ui-type", value: type }] : [] });

test("quick-add: a bank account's, a credit card's, an other current asset's, and a transfer for any other", () => {
  expect(quickAddTypes(account("Assets:Checking", "bank"))).toEqual(["expense", "deposit", "check", "transfer"]);
  // Made outside the app: an asset with no type is offered a bank's, as its register is.
  expect(quickAddTypes(account("Assets:Cash"))).toEqual(["expense", "deposit", "check", "transfer"]);
  expect(quickAddTypes(account("Liabilities:Visa", "credit-card"))).toEqual(["expense", "cc-credit", "transfer"]);
  expect(quickAddTypes(account("Assets:Prepaid", "other-current-asset"))).toEqual(["expense", "transfer"]);
  expect(quickAddTypes(account("Assets:Van", "fixed-asset"))).toEqual(["transfer"]);
  expect(quickAddTypes(account("Assets:Deposits", "other-asset"))).toEqual(["transfer"]);
  expect(quickAddTypes(account("Liabilities:Loan", "long-term-liability"))).toEqual(["transfer"]);
  expect(quickAddTypes(account("Equity:Owner"))).toEqual(["transfer"]);
});
