import { expect, test } from "bun:test";

import { ACCOUNT_TYPE_KEYS, accountTypeKey } from "@/lib/accounts/account-type-keys";
import { ACCOUNT_TYPES } from "@/lib/accounts/account-types";

test("the keys are the types', in their order", () => {
  expect<readonly string[]>(ACCOUNT_TYPE_KEYS).toEqual(ACCOUNT_TYPES.map((type) => type.key));
});

test("a value that's no key reads as none", () => {
  expect(accountTypeKey("bank")).toBe("bank");
  expect(accountTypeKey("Bank")).toBeNull();
  expect(accountTypeKey(null)).toBeNull();
});
