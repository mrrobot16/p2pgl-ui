import { describe, expect, test } from "bun:test";

import { accountDetails, detailChanges, newAccountMetadata, NO_DETAILS } from "@/lib/accounts/account-details";
import { ACCOUNT_TYPES } from "@/lib/accounts/account-types";
import { automaticLabel } from "@/lib/accounts/cash-flow-sections";

describe("an account's cash flow section", () => {
  test("Automatic names the section gl-node gives each type; none without a type or off the balance sheet", () => {
    expect(Object.fromEntries(ACCOUNT_TYPES.map((type) => [type.key, automaticLabel(type.key)]))).toEqual({
      bank: "Automatic (Cash)",
      "accounts-receivable": "Automatic (Operating)",
      "other-current-asset": "Automatic (Operating)",
      "fixed-asset": "Automatic (Investing)",
      "other-asset": "Automatic (Investing)",
      "credit-card": "Automatic (Operating)",
      "accounts-payable": "Automatic (Operating)",
      "other-current-liability": "Automatic (Operating)",
      "long-term-liability": "Automatic (Financing)",
      equity: "Automatic (Financing)",
      income: "Automatic",
      "other-income": "Automatic",
      "cost-of-goods-sold": "Automatic",
      expenses: "Automatic",
      "other-expense": "Automatic"
    });
    expect(automaticLabel(null)).toBe("Automatic");
  });

  test("kept in ui-cash-flow when chosen, cleared by Automatic; a value gl-node doesn't know reads as Automatic", () => {
    const investing = { ...NO_DETAILS, cashFlow: "investing" as const };
    expect(newAccountMetadata("id-1", investing)).toEqual([{ key: "ui-id", value: "id-1" }, { key: "ui-cash-flow", value: "investing" }]);
    expect(newAccountMetadata("id-1", NO_DETAILS)).toEqual([{ key: "ui-id", value: "id-1" }]);
    expect(detailChanges(NO_DETAILS, investing)).toEqual([{ key: "ui-cash-flow", value: "investing" }]);
    expect(detailChanges(investing, NO_DETAILS)).toEqual([{ key: "ui-cash-flow", value: "" }]);
    expect(accountDetails([{ key: "ui-cash-flow", value: "investing" }]).cashFlow).toBe("investing");
    expect(accountDetails([{ key: "ui-cash-flow", value: "Savings" }]).cashFlow).toBeNull();
  });
});
