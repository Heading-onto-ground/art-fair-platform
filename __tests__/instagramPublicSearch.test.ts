import { readFileSync } from "fs";
import { resolve } from "path";
import { describe, expect, it } from "vitest";
import { applyPlan } from "@/lib/instagram/applyPlan";
import { searchPublicInstagramPosts, type PublicSearchPost } from "@/lib/instagram/publicSearch";
import { databaseSearchPosts, postsOwnedBy, type StoredSearchRow } from "@/lib/instagram/searchSource";
import { planSync } from "@/lib/instagram/syncPlanner";
import { makeMockPost } from "@/lib/instagram/mockGraph";
import type { ConnectionRow } from "@/lib/instagram/types";

const NOW = new Date("2026-12-03T00:00:00Z");

function connection(over: Partial<ConnectionRow> = {}): ConnectionRow {
  return {
    id: "c1",
    artistProfileId: "ap1",
    igUserId: "1784",
    igUsername: "1wh13",
    accountType: "Media_Creator",
    status: "ACTIVE",
    syncMode: "SELECTED_ONLY",
    syncTags: [],
    autoSyncSince: null,
    connectedAt: NOW,
    lastSyncAt: null,
    ...over,
  };
}

function post(over: Partial<PublicSearchPost> = {}): PublicSearchPost {
  return {
    id: "a",
    permalink: "https://www.instagram.com/p/a/",
    artistName: "1wh13",
    publishedAt: "2026-12-03T01:00:00.000Z",
    caption: "studio night",
    hashtags: ["robart"],
    publicConsent: true,
    connectionActive: true,
    ...over,
  };
}

describe("dynamic Instagram search", () => {
  it("has no saved catalog and hides posts without consent or a live connection", () => {
    const source = readFileSync(resolve(__dirname, "../lib/instagram/publicSearch.ts"), "utf8");
    expect(source).not.toContain("APPROVED_PUBLIC");
    expect(source).not.toContain("Dge8dMcB");
    const rows = [
      post(),
      post({ id: "hidden", publicConsent: false, publishedAt: "2026-12-04T00:00:00.000Z" }),
      post({ id: "gone", connectionActive: false, caption: "studio night" }),
    ];
    expect(searchPublicInstagramPosts("", rows).items.map((item) => item.id)).toEqual(["a"]);
    expect(searchPublicInstagramPosts("#robart", rows).items.map((item) => item.id)).toEqual(["a"]);
    expect(searchPublicInstagramPosts("#other", rows).items).toEqual([]);
    expect(searchPublicInstagramPosts("studio", rows).items.map((item) => item.id)).toEqual(["a"]);
    expect(searchPublicInstagramPosts("1WH13", rows).items.map((item) => item.id)).toEqual(["a"]);
  });

  it("pages by Instagram publish time without repeating a row", () => {
    const rows = [
      post({ id: "new", publishedAt: "2026-12-03T03:00:00.000Z" }),
      post({ id: "mid", publishedAt: "2026-12-02T03:00:00.000Z" }),
      post({ id: "old", publishedAt: "2026-12-01T03:00:00.000Z" }),
    ];
    const first = searchPublicInstagramPosts("", rows, { limit: 2 });
    expect(first.items.map((item) => item.id)).toEqual(["new", "mid"]);
    const second = searchPublicInstagramPosts("", rows, { limit: 2, cursor: first.nextCursor });
    expect(second.items.map((item) => item.id)).toEqual(["old"]);
    expect(second.nextCursor).toBeNull();
  });
});

describe("publication modes and caption refresh", () => {
  it("publishes only posts made after AUTO_PUBLIC consent", () => {
    const conn = connection({ syncMode: "AUTO_PUBLIC", autoSyncSince: new Date("2026-11-30T00:00:00Z") });
    const plan = planSync({
      connection: conn,
      existing: [],
      fetched: [makeMockPost(0), makeMockPost(2)],
      fetchComplete: true,
    });
    expect(plan.toCreate.map((item) => item.status)).toEqual(["PUBLISHED", "CANDIDATE"]);
    expect(plan.toCreate[0].publishReason).toBe("AUTO_NEW");
  });

  it("keeps PRIVATE from publishing a selected post", () => {
    const plan = planSync({
      connection: connection({ syncMode: "PRIVATE" }),
      existing: [],
      fetched: [makeMockPost(0)],
      fetchComplete: true,
      selectedExternalIds: ["mock_0000"],
    });
    expect(plan.toCreate[0].status).toBe("CANDIDATE");
    expect(plan.toCreate[0].publishReason).toBeNull();
  });

  it("refreshes a caption and hashtag while keeping the original publish time", () => {
    const conn = connection();
    const original = makeMockPost(1, { caption: "first", timestamp: "2026-08-01T00:00:00+0000" });
    const created = planSync({ connection: conn, existing: [], fetched: [original], fetchComplete: true, selectedExternalIds: [original.id] });
    const rows = applyPlan([], created, conn, NOW, () => "row1");
    expect(rows[0].publishedAt.toISOString()).toBe("2026-08-01T00:00:00.000Z");
    const edited = makeMockPost(1, { caption: "first #robart", timestamp: "2026-08-01T00:00:00+0000" });
    const update = planSync({ connection: conn, existing: rows, fetched: [edited], fetchComplete: false });
    const next = applyPlan(rows, update, conn, NOW, () => "unused");
    expect(update.toUpdate).toHaveLength(1);
    expect(next[0].caption).toBe("first #robart");
    expect(next[0].hashtags).toContain("robart");
    expect(next[0].publishedAt.toISOString()).toBe("2026-08-01T00:00:00.000Z");
    expect(next[0].status).toBe("PUBLISHED");
    expect(next[0].consentedAt).toEqual(rows[0].consentedAt);
  });

  it("keeps an existing private post private when AUTO_PUBLIC sees it again", () => {
    const conn = connection({ syncMode: "AUTO_PUBLIC", autoSyncSince: new Date("2026-12-01T00:00:00Z") });
    const old = makeMockPost(3, { caption: "old #art#photoshoot", timestamp: "2026-11-01T00:00:00+0000" });
    const created = planSync({ connection: connection(), existing: [], fetched: [old], fetchComplete: true });
    const rows = applyPlan([], created, connection(), NOW, () => "old");
    expect(rows[0].status).toBe("CANDIDATE");
    const again = planSync({ connection: conn, existing: rows, fetched: [old], fetchComplete: false });
    expect(again.toUpdate).toHaveLength(0);
    expect(again.toCreate).toHaveLength(0);
    const visible = searchPublicInstagramPosts("#ART", [
      {
        id: rows[0].externalMediaId,
        permalink: rows[0].permalink,
        artistName: "1wh13",
        publishedAt: rows[0].publishedAt.toISOString(),
        caption: rows[0].caption ?? "",
        hashtags: rows[0].hashtags,
        publicConsent: false,
        connectionActive: true,
      },
    ]);
    expect(visible.items).toEqual([]);
  });

  it("adds one new consented post and searches it without a catalog", () => {
    const since = new Date("2026-12-03T00:00:00Z");
    const conn = connection({ syncMode: "AUTO_PUBLIC", autoSyncSince: since });
    const existingPost = makeMockPost(1, { timestamp: "2026-08-01T00:00:00+0000" });
    const kept = applyPlan(
      [],
      planSync({
        connection: connection(),
        existing: [],
        fetched: [existingPost],
        fetchComplete: true,
        selectedExternalIds: [existingPost.id],
      }),
      connection(),
      NOW,
      () => "kept",
    );
    const fresh = makeMockPost(0, { caption: "#art#photoshoot", timestamp: "2026-12-04T10:44:56+0900" });
    const plan = planSync({ connection: conn, existing: kept, fetched: [fresh, existingPost], fetchComplete: false });
    expect(plan.toCreate).toHaveLength(1);
    expect(plan.toMarkSourceRemoved).toEqual([]);
    const rows = applyPlan(kept, plan, conn, NOW, () => "new");
    expect(rows).toHaveLength(2);
    expect(new Set(rows.map((row) => row.externalMediaId)).size).toBe(2);
    const created = rows.find((row) => row.externalMediaId === fresh.id)!;
    expect(created.publishedAt.toISOString()).toBe("2026-12-04T01:44:56.000Z");
    expect(created.status).toBe("PUBLISHED");
    expect(created.hashtags).toEqual(["art", "photoshoot"]);
    expect(rows.find((row) => row.externalMediaId === existingPost.id)?.status).toBe("PUBLISHED");
    const searchable = rows.map((row) => ({
      id: row.externalMediaId,
      permalink: row.permalink,
      artistName: "1wh13",
      publishedAt: row.publishedAt.toISOString(),
      caption: row.caption ?? "",
      hashtags: row.hashtags,
      publicConsent: row.status === "PUBLISHED" && row.consentedAt !== null,
      connectionActive: true,
    }));
    expect(searchPublicInstagramPosts("#photoshoot", searchable).items.map((item) => item.id)).toEqual([fresh.id]);
    expect(searchPublicInstagramPosts("#ART", searchable).items.map((item) => item.id)).toEqual([fresh.id]);
    expect(searchPublicInstagramPosts("", searchable).items.map((item) => item.id)[0]).toBe(fresh.id);
  });
});

describe("database search source", () => {
  it("returns no posts when the database has none and drops rows without consent", () => {
    const source = readFileSync(resolve(__dirname, "../lib/instagram/searchSource.ts"), "utf8");
    expect(source).not.toContain("APPROVED_PUBLIC");
    expect(databaseSearchPosts([])).toEqual([]);
    const hidden: StoredSearchRow = {
      externalMediaId: "hidden",
      permalink: "https://www.instagram.com/p/hidden/",
      artistName: "other",
      artistProfileId: "artist-b",
      publishedAt: new Date("2026-12-04T00:00:00.000Z"),
      caption: "#art",
      hashtags: ["art"],
      status: "CANDIDATE",
      moderation: "OK",
      consentedAt: null,
      publishReason: null,
      connectionStatus: "ACTIVE",
    };
    const visible: StoredSearchRow = {
      ...hidden,
      externalMediaId: "visible",
      artistName: "1wh13",
      artistProfileId: "artist-a",
      status: "PUBLISHED",
      consentedAt: NOW,
      publishReason: "ARTIST_SELECTED",
    };
    expect(databaseSearchPosts([hidden, visible]).map((item) => item.id)).toEqual(["visible"]);
    expect(postsOwnedBy([hidden, visible], "artist-a").map((item) => item.externalMediaId)).toEqual(["visible"]);
    expect(searchPublicInstagramPosts("#art", databaseSearchPosts([hidden])).items).toEqual([]);
  });
});

describe("deleted and withdrawn posts", () => {
  it("hides a post only after a complete fetch shows it is gone", () => {
    const conn = connection();
    const kept = makeMockPost(1);
    const gone = makeMockPost(2, { caption: "remove me #art" });
    const rows = applyPlan(
      [],
      planSync({
        connection: conn,
        existing: [],
        fetched: [kept, gone],
        fetchComplete: true,
        selectedExternalIds: [kept.id, gone.id],
      }),
      conn,
      NOW,
      (() => {
        let n = 0;
        return () => `row${++n}`;
      })(),
    );
    const partial = planSync({ connection: conn, existing: rows, fetched: [kept], fetchComplete: false });
    expect(partial.toMarkSourceRemoved).toEqual([]);
    const complete = planSync({ connection: conn, existing: rows, fetched: [kept], fetchComplete: true });
    expect(complete.toMarkSourceRemoved).toHaveLength(1);
    const next = applyPlan(rows, complete, conn, NOW, () => "unused");
    const removed = next.find((row) => row.externalMediaId === gone.id)!;
    expect(removed.status).toBe("SOURCE_REMOVED");
    expect(removed.caption).toBeNull();
    expect(searchPublicInstagramPosts("#art", [{
      id: removed.externalMediaId,
      permalink: removed.permalink,
      artistName: "1wh13",
      publishedAt: removed.publishedAt.toISOString(),
      caption: removed.caption ?? "",
      hashtags: removed.hashtags,
      publicConsent: false,
      connectionActive: true,
    }]).items).toEqual([]);
  });

  it("keeps a withdrawal private when a later sync refreshes the caption", () => {
    const conn = connection({ syncMode: "AUTO_PUBLIC", autoSyncSince: new Date("2026-01-01T00:00:00Z") });
    const media = makeMockPost(1, { caption: "first", timestamp: "2026-08-01T00:00:00+0000" });
    const created = applyPlan(
      [],
      planSync({ connection: connection(), existing: [], fetched: [media], fetchComplete: true, selectedExternalIds: [media.id] }),
      connection(),
      NOW,
      () => "row",
    );
    created[0].status = "CANDIDATE";
    created[0].consentedAt = null;
    created[0].publishReason = null;
    const edited = makeMockPost(1, { caption: "first #art", timestamp: "2026-08-01T00:00:00+0000" });
    const next = applyPlan(
      created,
      planSync({ connection: conn, existing: created, fetched: [edited], fetchComplete: false }),
      conn,
      NOW,
      () => "unused",
    );
    expect(next[0].status).toBe("CANDIDATE");
    expect(next[0].hashtags).toContain("art");
    expect(next[0].publishedAt.toISOString()).toBe("2026-08-01T00:00:00.000Z");
  });
});
