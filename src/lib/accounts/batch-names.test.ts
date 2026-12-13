import { describe, expect, test } from "bun:test";

import { accountNames } from "@/lib/accounts/account-display";
import { batchChanges, batchProblems, batchSavedMessage } from "@/lib/accounts/batch-names";
import { saveBatchNames } from "@/lib/accounts/batch-save";

const ACCOUNTS = [
  { name: "Expenses:Office", metadata: [{ key: "ui-name", value: "Office" }] },
  { name: "Expenses:Office:Rent", metadata: [{ key: "ui-name", value: "Rent" }] },
  { name: "Expenses:Office:Supplies" },
  { name: "Expenses:Travel" },
  { name: "Expenses:Meals-with-clients" }
];
const NAMES = accountNames(ACCOUNTS);
const ALL = ACCOUNTS.map((account) => account.name);

describe("the names changed", () => {
  test("only boxes whose trimmed text differs from the name shown; an emptied box counts, to be refused", () => {
    expect(
      batchChanges(
        {
          "Expenses:Office:Rent": " Rent ",
          // Shown with spaces for its hyphens: typing that is no change.
          "Expenses:Meals-with-clients": "Meals with clients",
          "Expenses:Travel": "  Trips ",
          "Expenses:Office:Supplies": "   "
        },
        NAMES
      )
    ).toEqual([
      { name: "Expenses:Travel", typed: "Trips" },
      { name: "Expenses:Office:Supplies", typed: "" }
    ]);
    expect(batchChanges({}, NAMES)).toEqual([]);
  });
});

describe("Save's checks", () => {
  test("step 36's refusals, each by its account", () => {
    const changes = batchChanges({ "Expenses:Travel": "", "Expenses:Office:Supplies": "Paper: toner", "Expenses:Meals-with-clients": "office" }, NAMES);
    expect(batchProblems(changes, NAMES, ALL)).toEqual({
      "Expenses:Travel": "Enter the account's name.",
      "Expenses:Office:Supplies": "An account's name can't contain a colon.",
      "Expenses:Meals-with-clients": "There's already an account named office under Expenses."
    });
  });

  test("against the names as they'd be after saving: two typed alike under one parent are both refused, two swapped aren't", () => {
    const alike = batchChanges({ "Expenses:Travel": "Trips", "Expenses:Meals-with-clients": "trips" }, NAMES);
    expect(batchProblems(alike, NAMES, ALL)).toEqual({
      "Expenses:Travel": "There's already an account named Trips under Expenses.",
      "Expenses:Meals-with-clients": "There's already an account named trips under Expenses."
    });
    const swapped = batchChanges({ "Expenses:Office:Rent": "Supplies", "Expenses:Office:Supplies": "Rent" }, NAMES);
    expect(batchProblems(swapped, NAMES, ALL)).toEqual({});
    // An account renamed away frees its name for another under the same parent.
    const freed = batchChanges({ "Expenses:Office": "Admin", "Expenses:Travel": "Office" }, NAMES);
    expect(batchProblems(freed, NAMES, ALL)).toEqual({});
    // The same name under another parent is fine.
    expect(batchProblems(batchChanges({ "Expenses:Travel": "Rent" }, NAMES), NAMES, ALL)).toEqual({});
  });
});

describe("saving", () => {
  test("one updateAccount per name, in order, with ui-name alone", async () => {
    const asked: Record<string, unknown>[] = [];
    const saved = await saveBatchNames(
      [
        { name: "Expenses:Travel", typed: "Trips" },
        { name: "Expenses:Office:Rent", typed: "Lease" }
      ],
      async (operation, variables) => {
        expect(operation).toContain("updateAccount");
        asked.push(variables);
        return { updateAccount: true };
      },
      String
    );
    expect(saved).toEqual({ saved: ["Expenses:Travel", "Expenses:Office:Rent"], error: null });
    expect(asked).toEqual([
      { name: "Expenses:Travel", metadata: [{ key: "ui-name", value: "Trips" }] },
      { name: "Expenses:Office:Rent", metadata: [{ key: "ui-name", value: "Lease" }] }
    ]);
  });

  test("a failure stops there, with gl-node's words; the rest aren't sent", async () => {
    let calls = 0;
    const saved = await saveBatchNames(
      [
        { name: "Expenses:Travel", typed: "Trips" },
        { name: "Expenses:Office:Rent", typed: "Lease" },
        { name: "Expenses:Office:Supplies", typed: "Paper" }
      ],
      async () => {
        calls += 1;
        if (calls === 2) throw new Error("The node didn't answer.");
        return { updateAccount: true };
      },
      (error) => (error instanceof Error ? error.message : "")
    );
    expect(saved).toEqual({ saved: ["Expenses:Travel"], error: "The node didn't answer." });
    expect(calls).toBe(2);
  });

  test("the toast's words", () => {
    expect(batchSavedMessage(3)).toBe("Updated 3 accounts");
    expect(batchSavedMessage(1)).toBe("Updated 1 account");
    expect(batchSavedMessage(3, 5)).toBe("Updated 3 of 5 accounts");
    expect(batchSavedMessage(0, 1)).toBe("Updated 0 of 1 account");
  });
});
