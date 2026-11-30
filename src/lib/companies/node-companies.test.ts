import { describe, expect, test } from "bun:test";

import { invitationAddress, nodeHost } from "@/lib/companies/node-companies";

describe("node addresses", () => {
  test("an invitation's address is the node's host name; the screen names the node with its port", () => {
    expect(invitationAddress("https://books.example.com")).toBe("books.example.com");
    expect(invitationAddress("http://127.0.0.1:55874")).toBe("127.0.0.1");
    expect(nodeHost("http://127.0.0.1:55874")).toBe("127.0.0.1:55874");
    expect(invitationAddress("not a url")).toBe("");
  });
});
