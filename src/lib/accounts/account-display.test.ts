import { describe, expect, test } from "bun:test";

import { accountNamedBy, accountNames, NO_NAMES, nameMatches, partShown, searchWords, shownName, shownNameProblem, shownPath, shownPathUnderRoot } from "@/lib/accounts/account-display";

const typed = (value: string) => [{ key: "ui-name", value }];

const NAMES = accountNames([
  { name: "Assets:Main", metadata: typed("Main & Co") },
  { name: "Assets:Main:Petty-Cash", metadata: typed("  Petty Cash  ") },
  { name: "Expenses:Office", metadata: [{ key: "ui-type", value: "expenses" }] },
  { name: "Expenses:Office:Rent", metadata: typed("") },
  { name: "Expenses:Travel" }
]);

describe("the names typed", () => {
  test("only accounts with a name typed are in it, trimmed; an empty one, other keys or no metadata leave it out", () => {
    expect([...NAMES]).toEqual([
      ["Assets:Main", "Main & Co"],
      ["Assets:Main:Petty-Cash", "Petty Cash"]
    ]);
    expect(accountNames([{ name: "Assets:Bank", metadata: null }]).size).toBe(0);
  });
});

describe("the name shown", () => {
  test("the name as typed, else the Beancount part with hyphens as spaces", () => {
    expect(shownName(NAMES, "Assets:Main:Petty-Cash")).toBe("Petty Cash");
    expect(shownName(NAMES, "Expenses:Office:Coffee-and-Snacks")).toBe("Coffee and Snacks");
    expect(shownName(NO_NAMES, "Assets:Main:Petty-Cash")).toBe("Petty Cash");
    expect(shownName(NO_NAMES, "Assets")).toBe("Assets");
    expect(partShown("Shareholder-contribution2")).toBe("Shareholder contribution2");
  });

  test("the path shows each parent by its own name, the root as it is", () => {
    expect(shownPath(NAMES, "Assets:Main:Petty-Cash")).toBe("Assets › Main & Co › Petty Cash");
    expect(shownPath(NAMES, "Expenses:Office:Rent")).toBe("Expenses › Office › Rent");
    expect(shownPath(NAMES, "Equity")).toBe("Equity");
    expect(shownPathUnderRoot(NAMES, "Assets:Main:Petty-Cash")).toBe("Main & Co › Petty Cash");
    expect(shownPathUnderRoot(NAMES, "Equity")).toBe("Equity");
  });
});

describe("finding an account by either name", () => {
  test("a search matches the path shown or the Beancount name, and an empty one everything", () => {
    expect(nameMatches(NAMES, "Assets:Main:Petty-Cash", "petty cash")).toBe(true);
    expect(nameMatches(NAMES, "Assets:Main:Petty-Cash", "main & co")).toBe(true);
    expect(nameMatches(NAMES, "Assets:Main:Petty-Cash", "petty-cash")).toBe(true);
    expect(nameMatches(NAMES, "Assets:Main:Petty-Cash", "assets:main")).toBe(true);
    expect(nameMatches(NAMES, "Assets:Main:Petty-Cash", "rent")).toBe(false);
    expect(nameMatches(NAMES, "Assets:Main:Petty-Cash", "")).toBe(true);
    expect(searchWords("Assets:Main:Petty-Cash")).toEqual(["Assets:Main:Petty-Cash"]);
  });

  test("text names an account by its Beancount name or its path shown, any case; anything else names none", () => {
    const accounts = ["Assets:Main", "Assets:Main:Petty-Cash", "Expenses:Travel"];
    expect(accountNamedBy(NAMES, accounts, " assets:main:petty-cash ")).toBe("Assets:Main:Petty-Cash");
    expect(accountNamedBy(NAMES, accounts, "Assets › Main & Co › petty cash")).toBe("Assets:Main:Petty-Cash");
    expect(accountNamedBy(NAMES, accounts, "Expenses › Travel")).toBe("Expenses:Travel");
    expect(accountNamedBy(NAMES, accounts, "Petty Cash")).toBeNull();
    expect(accountNamedBy(NAMES, accounts, "  ")).toBeNull();
  });
});

describe("a name that can't be used", () => {
  const accounts = ["Assets:Main", "Assets:Main:Petty-Cash", "Expenses:Office", "Expenses:Office:Rent", "Expenses:Rent"];

  test("an empty name, and a colon, are refused", () => {
    expect(shownNameProblem("  ", "Assets:Main", NAMES, accounts)).toBe("Enter the account's name.");
    expect(shownNameProblem("Petty:Cash", "Assets:Main", NAMES, accounts)).toBe("An account's name can't contain a colon.");
  });

  test("a name another account under the same parent shows, any case, is refused, the parent by its name shown", () => {
    expect(shownNameProblem("petty cash", "Assets:Main", NAMES, accounts)).toBe("There's already an account named petty cash under Main & Co.");
    expect(shownNameProblem("Rent", "Expenses:Office", NAMES, accounts)).toBe("There's already an account named Rent under Office.");
    expect(shownNameProblem("Office", "Expenses", NAMES, accounts)).toBe("There's already an account named Office under Expenses.");
  });

  test("the same name under another parent, or the account's own name when renaming it, is fine", () => {
    expect(shownNameProblem("Petty Cash", "Assets", NAMES, accounts)).toBeNull();
    expect(shownNameProblem("Rent", "Expenses:Travel", NAMES, accounts)).toBeNull();
    expect(shownNameProblem("Petty cash", "Assets:Main", NAMES, accounts, "Assets:Main:Petty-Cash")).toBeNull();
  });
});
