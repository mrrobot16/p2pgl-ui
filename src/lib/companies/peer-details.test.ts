import { describe, expect, test } from "bun:test";

import { detailsChanged, peerDraft, sentDetails } from "@/lib/companies/peer-details";

const UNNAMED = { name: null, webAddress: null };
const MIAMI = { name: "Miami office", webAddress: "https://miami.example.com" };

describe("a server's details", () => {
  test("the boxes open with what's set, empty for none", () => {
    expect(peerDraft(MIAMI)).toEqual({ name: "Miami office", webAddress: "https://miami.example.com" });
    expect(peerDraft(UNNAMED)).toEqual({ name: "", webAddress: "" });
  });

  test("sent trimmed, the address without a last slash, an empty box as none (gl-node clears it)", () => {
    expect(sentDetails({ name: " Miami office ", webAddress: " https://miami.example.com/ " })).toEqual({ peerName: "Miami office", webAddress: "https://miami.example.com" });
    expect(sentDetails({ name: "  ", webAddress: "" })).toEqual({ peerName: null, webAddress: null });
  });

  test("only a change is worth sending", () => {
    expect(detailsChanged(UNNAMED, { name: " ", webAddress: "" })).toBe(false);
    expect(detailsChanged(MIAMI, { name: "Miami office", webAddress: "https://miami.example.com/" })).toBe(false);
    expect(detailsChanged(MIAMI, { name: "Miami office", webAddress: "" })).toBe(true);
    expect(detailsChanged(UNNAMED, { name: "Backup", webAddress: "" })).toBe(true);
  });
});
