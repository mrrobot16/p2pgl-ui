import { describe, expect, test } from "bun:test";

import { accountDetails } from "@/lib/accounts/account-details";
import { changeSubaccountsQuestion, listedTypeOf, ownTypeOf, parentsFor, parentTypeOf, partwayMessage, subaccountsToChange } from "@/lib/accounts/subaccount-types";

function account(name: string, type: string | null = null, closedOn: string | null = null) {
  return { name, closedOn, metadata: type ? [{ key: "ui-type", value: type }] : [] };
}

const ACCOUNTS = [
  account("Assets:Bank", "bank"),
  account("Assets:Bank:Checking"),
  account("Assets:Bank:Deposit", "other-asset"),
  account("Assets:Bank:Deposit:Old", "other-asset", "2026-06-30"),
  account("Assets:Bank:Savings", "bank"),
  account("Assets:Bank:Wrong", "expenses"),
  account("Assets:Banknotes", "other-asset"),
  account("Assets:Closed", "bank", "2026-06-30"),
  account("Assets:Loose"),
  account("Liabilities:Card", "credit-card")
];

describe("the type an account goes by", () => {
  test("its own, or its nearest parent's; one of another root counts as none", () => {
    expect(listedTypeOf("Assets:Bank:Checking", ACCOUNTS)).toBe("bank");
    expect(listedTypeOf("Assets:Bank:Wrong", ACCOUNTS)).toBe("bank");
    expect(listedTypeOf("Assets:Loose", ACCOUNTS)).toBeNull();
    expect(ownTypeOf(account("Assets:Bank:Wrong", "expenses"))).toBeNull();
    expect(ownTypeOf(account("Assets:Bank", "bank"))).toBe("bank");
  });

  test("a subaccount's parent's; none for an account under no other", () => {
    expect(parentTypeOf("Assets:Bank:Deposit", ACCOUNTS)).toBe("bank");
    // Checking has no type: Bank's is the nearest.
    expect(parentTypeOf("Assets:Bank:Checking:Petty", ACCOUNTS)).toBe("bank");
    expect(parentTypeOf("Assets:Loose:Change", ACCOUNTS)).toBeNull();
    expect(parentTypeOf("Assets:Bank", ACCOUNTS)).toBeNull();
  });
});

test("the parents offered: open accounts that go by the type, and those with none", () => {
  expect(parentsFor("bank", ACCOUNTS)).toEqual(["Assets:Bank", "Assets:Bank:Checking", "Assets:Bank:Savings", "Assets:Bank:Wrong", "Assets:Loose"]);
  expect(parentsFor("other-asset", ACCOUNTS)).toEqual(["Assets:Bank:Deposit", "Assets:Banknotes", "Assets:Loose"]);
  expect(parentsFor("credit-card", ACCOUNTS)).toEqual(["Liabilities:Card"]);
});

describe("a parent's new type", () => {
  const reached = (type: "bank" | "fixed-asset") => subaccountsToChange("Assets:Bank", type, ACCOUNTS.map((each) => ({ ...each, details: accountDetails(each.metadata) }))).map((each) => each.name);

  test("reaches every subaccount with another type of its own, inactive ones too; those with none follow it", () => {
    expect(reached("fixed-asset")).toEqual(["Assets:Bank:Deposit", "Assets:Bank:Deposit:Old", "Assets:Bank:Savings"]);
    expect(reached("bank")).toEqual(["Assets:Bank:Deposit", "Assets:Bank:Deposit:Old"]);
  });

  test("the question, and what a save that stopped partway says", () => {
    expect(changeSubaccountsQuestion(3, "bank", "Assets:Bank")).toEqual({ title: "Change 3 subaccounts too?", message: "They'll be Bank, like Assets:Bank.", confirmLabel: "Change them" });
    expect(changeSubaccountsQuestion(1, "bank", "Assets:Bank")).toEqual({ title: "Change 1 subaccount too?", message: "It'll be Bank, like Assets:Bank.", confirmLabel: "Change it" });
    expect(partwayMessage("Bank", 1, 3, "The node didn't answer.")).toBe("1 of 3 subaccounts changed, and Bank wasn't. The node didn't answer. Save again to finish.");
    expect(partwayMessage("Bank", 3, 3, "The node didn't answer.")).toBe("The subaccounts were changed, but Bank wasn't. The node didn't answer. Save again to finish.");
  });
});
