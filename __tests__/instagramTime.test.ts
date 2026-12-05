import { describe, expect, it } from "vitest";
import { searchRecentPosts } from "@/lib/instagram/recentSearch";
import { publishedInstagramEmbeds } from "@/lib/instagram/publicEmbeds";
import { confirmedPublishInstant, formatInstagramTime, parseIgTimestamp, parseStoredUtcTimestamp } from "@/lib/instagram/time";

describe("instagram publish time", () => {
  it("keeps a zoned Graph timestamp as one UTC instant", () => {
    expect(parseIgTimestamp("2026-12-03T10:44:56+0000")?.toISOString()).toBe("2026-12-03T10:44:56.000Z");
    expect(parseIgTimestamp("2026-12-03T19:44:56+0900")?.toISOString()).toBe("2026-12-03T10:44:56.000Z");
    expect(parseIgTimestamp("2026-12-04T00:30:00+0900")?.toISOString()).toBe("2026-12-03T15:30:00.000Z");
  });

  it("rejects digits that have no zone", () => {
    expect(parseIgTimestamp("2026-12-03 10:44:56")).toBeNull();
    expect(parseIgTimestamp("2026-12-03T10:44:56")).toBeNull();
  });

  it("reads stored UTC digits once and shows Korea time without shifting the stored instant", () => {
    const stored = parseStoredUtcTimestamp("2026-12-03 10:44:56");
    expect(stored.toISOString()).toBe("2026-12-03T10:44:56.000Z");
    expect(formatInstagramTime(stored, "ko-KR")).toContain("19:44");
    expect(parseStoredUtcTimestamp(stored.toISOString()).toISOString()).toBe("2026-12-03T10:44:56.000Z");
  });

  it("corrects only the catalog row whose Graph instant is on record", () => {
    expect(confirmedPublishInstant("Dge8dMcB-Vt", "2026-12-03T01:44:56.000Z")).toBe("2026-12-03T10:44:56.000Z");
    expect(confirmedPublishInstant("DcDjpvFpPs4", "2026-08-15T00:23:16.000Z")).toBe("2026-08-15T00:23:16.000Z");
    expect(confirmedPublishInstant("DbQbvHnpD-d", "2026-07-26T03:52:51.000Z")).toBe("2026-07-26T03:52:51.000Z");
    expect(confirmedPublishInstant("DXWuPkzCerp", "2026-04-20T04:24:23.000Z")).toBe("2026-04-20T04:24:23.000Z");
    const found = searchRecentPosts("");
    expect(found[0]?.publishedAt).toBe("2026-12-03T10:44:56.000Z");
    expect(found.map((item) => item.id)).toEqual(publishedInstagramEmbeds().map((item) => item.id));
  });
});
