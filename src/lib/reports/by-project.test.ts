import { describe, expect, test } from "bun:test";

import { NO_NAMES } from "@/lib/accounts/account-display";
import type { Project } from "@/lib/projects/projects";
import { MAXIMUM_PROJECT_COLUMNS, byProjectReport, projectQuery, reportProjectChoices } from "@/lib/reports/by-project";

const usd = (number: string) => ({ number, currency: "USD" });
type Figures = { account: string; balances: { number: string; currency: string }[] };
const figures = (account: string, number: string): Figures => ({ account, balances: [usd(number)] });
const group = (value: string | null, income: Figures[], expenses: Figures[], net: string, exact = true) => ({ value, exact, income, expenses, net: [usd(net)] });
const NO_TYPES = new Map<string, string>();

const KITCHEN: Project = { identifier: "kitchen-remodel", name: "Kitchen remodel", status: "in-progress" };
// Its id sorts first; its name last.
const ATTIC: Project = { identifier: "attic", name: "Zoe's attic", status: "completed" };

const BOOKS = {
  // As gl-node lists them: by value in character order, the lines with none last.
  groups: [
    group("P-104", [], [figures("Expenses:Materials", "12.00")], "-12.00"),
    group("attic", [figures("Income:Sales", "-900.00")], [figures("Expenses:Labor", "250.00")], "650.00"),
    group("kitchen-remodel", [figures("Income:Sales", "-5000.00")], [figures("Expenses:Materials", "812.40"), figures("Expenses:Labor", "1000.00")], "3187.60"),
    group(null, [figures("Income:Interest", "-2.50")], [figures("Expenses:Rent", "700.00")], "-697.50")
  ],
  total: {
    exact: true,
    income: [figures("Income:Interest", "-2.50"), figures("Income:Sales", "-5900.00")],
    expenses: [figures("Expenses:Labor", "1250.00"), figures("Expenses:Materials", "824.40"), figures("Expenses:Rent", "700.00")],
    net: [usd("3128.10")]
  }
};

function report(answer: typeof BOOKS, projects: readonly Project[], chosen = "") {
  return byProjectReport(answer, projects, chosen, NO_TYPES, NO_NAMES);
}

describe("byProjectReport", () => {
  test("a column per project by its name, an id with no project behind it as the id, then No project and Total", () => {
    const built = report(BOOKS, [ATTIC, KITCHEN]);
    expect(built?.columns.map((column) => column.label)).toEqual(["Kitchen remodel", "P-104", "Zoe's attic", "No project", "Total"]);
    expect(built?.columns.map((column) => (column.kind === "project" ? column.project : "total"))).toEqual(["kitchen-remodel", "P-104", "attic", null, "total"]);
    expect(built?.limitNote).toBeNull();
  });

  test("each column is its own statement: its rows, their sums, and gl-node's net; Total is the period's, never the columns added up", () => {
    const built = report(BOOKS, [ATTIC, KITCHEN]);
    const expenses = built?.statement.sections.get("expenses");
    expect(expenses?.nodes.map((node) => [node.label, node.own])).toEqual([
      ["Labor", [[usd("1000.00")], [], [usd("250.00")], [], [usd("1250.00")]]],
      ["Materials", [[usd("812.40")], [usd("12.00")], [], [], [usd("824.40")]]],
      ["Rent", [[], [], [], [usd("700.00")], [usd("700.00")]]]
    ]);
    expect(expenses?.total).toEqual([[usd("1812.4")], [usd("12")], [usd("250")], [usd("700")], [usd("2774.4")]]);
    expect(built?.statement.net).toEqual([[usd("3187.60")], [usd("-12.00")], [usd("650.00")], [usd("-697.50")], [usd("3128.10")]]);
    expect(built?.statement.showAddedTotals).toBe(true);
  });

  test("No project shows with nothing in it when every line has a project", () => {
    const built = report({ ...BOOKS, groups: BOOKS.groups.slice(0, 3) }, [KITCHEN]);
    expect(built?.columns.map((column) => column.label)).toEqual(["attic", "Kitchen remodel", "P-104", "No project", "Total"]);
    expect(built?.statement.net[3]).toEqual([]);
  });

  test("a rounded column leaves the added totals out", () => {
    const rounded = { ...BOOKS, groups: [{ ...BOOKS.groups[0], exact: false }, ...BOOKS.groups.slice(1)] };
    expect(report(rounded, [])?.statement.showAddedTotals).toBe(false);
    // Another project's column alone is still exact.
    expect(report(rounded, [], "attic")?.statement.showAddedTotals).toBe(true);
  });

  test("one project chosen: its column alone, under its name; nothing when it has no line in the period", () => {
    const built = report(BOOKS, [ATTIC, KITCHEN], "kitchen-remodel");
    expect(built?.columns).toEqual([{ kind: "project", key: "project:kitchen-remodel", project: "kitchen-remodel", label: "Kitchen remodel" }]);
    expect(built?.statement.net).toEqual([[usd("3187.60")]]);
    expect(built?.statement.sections.get("income")?.total).toEqual([[usd("-5000")]]);
    expect(report(BOOKS, [ATTIC, KITCHEN], "garage")).toBeNull();
  });

  test(`more than ${MAXIMUM_PROJECT_COLUMNS} projects: the first by name, and a note; Total still covers them all`, () => {
    const count = MAXIMUM_PROJECT_COLUMNS + 2;
    const many = { ...BOOKS, groups: Array.from({ length: count }, (unused, index) => group(`job-${index + 1}`, [], [figures("Expenses:Labor", "1.00")], "-1.00")) };
    const built = report(many, []);
    expect(built?.columns).toHaveLength(MAXIMUM_PROJECT_COLUMNS + 2);
    // By name, numbers in order: job-2 before job-10.
    expect(built?.columns.slice(0, 3).map((column) => column.label)).toEqual(["job-1", "job-2", "job-3"]);
    expect(built?.columns.at(-3)?.label).toBe(`job-${MAXIMUM_PROJECT_COLUMNS}`);
    expect(built?.limitNote).toBe(`Showing the first ${MAXIMUM_PROJECT_COLUMNS} of ${count} projects, by name. Total covers them all. Choose one in Project to see it on its own.`);
    expect(report(many, [], `job-${count}`)?.columns.map((column) => column.label)).toEqual([`job-${count}`]);
  });
});

test("reportProjectChoices: every project by name, completed too, then ids with no project behind them, and what the address asks for", () => {
  // As the Projects page folds them: by name.
  expect(reportProjectChoices([KITCHEN, ATTIC], BOOKS, "")).toEqual([
    { value: "kitchen-remodel", label: "Kitchen remodel" },
    { value: "attic", label: "Zoe's attic" },
    { value: "P-104", label: "P-104" }
  ]);
  expect(reportProjectChoices([KITCHEN], null, "garage")).toEqual([
    { value: "kitchen-remodel", label: "Kitchen remodel" },
    { value: "garage", label: "garage" }
  ]);
  expect(reportProjectChoices([], null, "")).toEqual([]);
});

test("projectQuery: the project's id, written for an address; nothing for All projects", () => {
  expect(projectQuery("")).toBe("");
  expect(projectQuery("kitchen-remodel")).toBe("project=kitchen-remodel");
  expect(projectQuery("café & bar")).toBe("project=caf%C3%A9+%26+bar");
});
