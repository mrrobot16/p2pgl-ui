import { describe, expect, test } from "bun:test";

import { connectionWord, lastHeardText, peersConnected, shortNodeId } from "@/lib/node-status/peers";

describe("peers", () => {
  test("a node id by its two ends; a short one whole", () => {
    expect(shortNodeId(`8f3a91${"0".repeat(54)}c27e`)).toBe("8f3a91…c27e");
    expect(shortNodeId("8f3a91c27e")).toBe("8f3a91c27e");
  });

  test("connected, and how many of them", () => {
    expect([connectionWord(true), connectionWord(false)]).toEqual(["Connected", "Not connected"]);
    expect(peersConnected([])).toBe("0");
    expect(peersConnected([{ connected: true }, { connected: false }])).toBe("1 of 2");
  });

  test("when it was last heard from, in the person's time zone with a plain space; none since the company started", () => {
    const at = "2026-12-15T20:41:40Z";
    const local = new Date(at).toLocaleString("en-US", { month: "2-digit", day: "2-digit", year: "numeric", hour: "numeric", minute: "2-digit" });
    expect(lastHeardText(at)).toBe(local.replace(/ /g, " "));
    expect(lastHeardText(at)).toMatch(/^\d\d\/\d\d\/2026, \d{1,2}:41 [AP]M$/);
    expect(lastHeardText(null)).toBe("Not since the last restart");
  });
});
