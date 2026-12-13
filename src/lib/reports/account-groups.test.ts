import { describe, expect, test } from "bun:test";

import { accountTypes, typeOfAccount } from "@/lib/accounts/account-type-lookup";
import { groupedSection, type GroupLayout } from "@/lib/reports/account-groups";
import { NO_NAMES } from "@/lib/accounts/account-display";

const usd = (number: string) => ({ number, currency: "USD" });
const line = (account: string, ...numbers: string[]) => ({ account, columns: numbers.map((number) => [usd(number)]) });

const LAYOUT: readonly GroupLayout[] = [
  { key: "current", label: "Current", groups: [{ type: "bank", label: "Banks" }, { type: "accounts-receivable", label: "Receivable" }] },
  { type: "fixed-asset", label: "Fixed" }
];

describe("an account's type", () => {
  const types = accountTypes([
    { name: "Assets:Bank", metadata: [{ key: "ui-id", value: "1" }, { key: "ui-type", value: "bank" }] },
    { name: "Assets:Bank:Van", metadata: [{ key: "ui-type", value: "fixed-asset" }] },
    { name: "Assets:Bank:Card", metadata: [{ key: "ui-type", value: "credit-card" }] },
    { name: "Assets:Other", metadata: [] }
  ]);
  const typeOf = (account: string) => typeOfAccount(account, types, ["bank", "fixed-asset"]);

  test("is its own, else its nearest parent's, else none", () => {
    expect(typeOf("Assets:Bank:Van")).toBe("fixed-asset");
    expect(typeOf("Assets:Bank:Van:Tyres")).toBe("fixed-asset");
    expect(typeOf("Assets:Bank:Checking:Main")).toBe("bank");
    expect(typeOf("Assets:Other")).toBeNull();
    // A name that only starts the same is no parent.
    expect(typeOf("Assets:Banking")).toBeNull();
  });

  test("one that doesn't fit the root counts as none", () => {
    expect(typeOf("Assets:Bank:Card")).toBe("bank");
    expect(typeOfAccount("Liabilities:Card", new Map([["Liabilities:Card", "bank"]]), ["credit-card"])).toBeNull();
  });
});

describe("groupedSection", () => {
  test("mixed types: the parent's heading in each group, with a total for each, per column", () => {
    const types = new Map([["Assets:Shop", "bank"], ["Assets:Shop:Van", "fixed-asset"]]);
    const section = groupedSection("Assets", [line("Assets:Shop", "10", "20"), line("Assets:Shop:Till", "1", "2"), line("Assets:Shop:Van", "0", "500"), line("Assets:Loose", "3", "3")], 2, LAYOUT, types, NO_NAMES);
    const [current, fixed] = section.groups;
    expect(current.groups.map((group) => group.label)).toEqual(["Banks"]);
    expect(current.nodes).toEqual([]);
    expect(current.total).toEqual([[usd("11")], [usd("22")]]);
    expect(current.groups[0].nodes.map((node) => [node.name, node.total])).toEqual([["Assets:Shop", [[usd("11")], [usd("22")]]]]);
    expect(fixed.nodes[0]).toMatchObject({ name: "Assets:Shop", own: null, total: [[usd("0")], [usd("500")]] });
    expect(section.nodes.map((node) => node.name)).toEqual(["Assets:Loose"]);
    expect(section.total).toEqual([[usd("14")], [usd("525")]]);
  });

  test("a group with no figures in any column is left out", () => {
    expect(groupedSection("Assets", [line("Assets:Van", "0")], 1, LAYOUT, new Map([["Assets:Van", "fixed-asset"]]), NO_NAMES).groups).toEqual([]);
  });
});
