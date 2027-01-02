import crypto from "crypto";
import { describe, expect, it, vi } from "vitest";
import { applyDisconnect, applyPlan } from "@/lib/instagram/applyPlan";
import {
  compareNewestFirst,
  decodeCursor,
  encodeCursor,
  keysetWhere,
  queryDiscover,
  type DiscoverItem,
} from "@/lib/instagram/discoverQuery";
import { formatInstagramTime, mapGraphMedia, parseIgTimestamp } from "@/lib/instagram/mapMedia";
import { parseStoredUtcTimestamp } from "@/lib/pgTimestamp";
import { createMockGraph, fetchAllMedia, makeMockPost } from "@/lib/instagram/mockGraph";
import {
  buildAuthorizeUrl,
  decryptToken,
  encryptToken,
  parseSignedRequest,
  shouldRefreshToken,
  normalizeOAuthLocale,
  readSignedOAuthState,
  signOAuthState,
  verifyOAuthState,
} from "@/lib/instagram/security";
import {
  isPubliclyVisible,
  needsMediaRefresh,
  planDisconnect,
  planSync,
} from "@/lib/instagram/syncPlanner";
import { disconnectArtist } from "@/lib/instagram/connectionService";
import { deletionStatusSections } from "@/lib/instagram/deletionStatusCopy";
import { deletionStatusUrl, handleDataDeletion } from "@/lib/instagram/metaCallbacks";
import { MemoryInstagramStore } from "@/lib/instagram/store/memory";
import type { StoredConnection, StoredMedia } from "@/lib/instagram/store/types";
import type { ConnectionRow, SyncedMediaRow } from "@/lib/instagram/types";

const NOW = new Date("2026-11-30T13:00:00Z");

function connection(over: Partial<ConnectionRow> = {}): ConnectionRow {
  return {
    id: "conn1",
    artistProfileId: "artist1",
    igUserId: "ig1",
    igUsername: "mock_artist",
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

let seq = 0;
const newId = () => `row${++seq}`;

describe("mapGraphMedia", () => {
  it("keeps the original Instagram timestamp as UTC", () => {
    expect(parseIgTimestamp("2019-09-26T22:36:43+0000")?.toISOString()).toBe("2019-09-26T22:36:43.000Z");
    expect(parseIgTimestamp("2026-12-03T19:44:56+0900")?.toISOString()).toBe("2026-12-03T10:44:56.000Z");
    expect(parseIgTimestamp("2026-12-03T10:44:56+0000")?.toISOString()).toBe("2026-12-03T10:44:56.000Z");
    expect(parseIgTimestamp("2026-12-03T19:44:56")).toBeNull();
    expect(formatInstagramTime("2026-12-03T10:44:56.000Z", "ko-KR")).toContain("19:44");
    expect(parseStoredUtcTimestamp("2026-12-03 10:44:56").toISOString()).toBe("2026-12-03T10:44:56.000Z");
    const r = mapGraphMedia(makeMockPost(0));
    expect(r.ok && r.media.publishedAt.toISOString()).toBe("2026-11-30T12:00:00.000Z");
  });

  it("extracts hashtags and keeps videos that have no media file URL", () => {
    const ok = mapGraphMedia(makeMockPost(1, { caption: "Ink #Drawing #서울 plain #a" }));
    expect(ok.ok && ok.media.hashtags).toEqual(["drawing", "서울"]);
    const video = mapGraphMedia(
      makeMockPost(2, { media_type: "VIDEO", media_url: undefined, thumbnail_url: "https://mock.invalid/thumb.jpg" }),
    );
    expect(video.ok && video.media.mediaUrl).toBe("https://mock.invalid/thumb.jpg");
    const videoFile = mapGraphMedia(
      makeMockPost(7, {
        media_type: "VIDEO",
        media_url: "https://mock.invalid/clip.mp4",
        thumbnail_url: "https://mock.invalid/clip-thumb.jpg",
      }),
    );
    expect(videoFile.ok && videoFile.media.mediaUrl).toBe("https://mock.invalid/clip-thumb.jpg");
    const videoOnly = mapGraphMedia(
      makeMockPost(8, { media_type: "VIDEO", media_url: "https://mock.invalid/only.mp4", thumbnail_url: undefined }),
    );
    expect(videoOnly.ok && videoOnly.media.mediaUrl).toBeNull();
    expect(video.ok && video.media.permalink).toContain("instagram.com/p/MOCK2");
    const bare = mapGraphMedia(
      makeMockPost(6, { media_type: "VIDEO", media_url: undefined, thumbnail_url: undefined }),
    );
    expect(bare.ok && bare.media.mediaUrl).toBeNull();
    expect(bare.ok && bare.media.publishedAt).toBeInstanceOf(Date);
    expect(mapGraphMedia(makeMockPost(3, { media_product_type: "STORY" }))).toEqual({ ok: false, reason: "NOT_FEED" });
    expect(mapGraphMedia(makeMockPost(4, { timestamp: "nope" }))).toEqual({ ok: false, reason: "BAD_TIMESTAMP" });
  });

  it("keeps carousel children that have a media URL or thumbnail, including video slides", () => {
    const r = mapGraphMedia(
      makeMockPost(5, {
        media_type: "CAROUSEL_ALBUM",
        media_url: undefined,
        children: {
          data: [
            { id: "c1", media_type: "IMAGE", media_url: "https://mock.invalid/1.jpg" },
            { id: "c2", media_type: "VIDEO", media_url: "https://mock.invalid/2.mp4" },
            { id: "c3", media_type: "IMAGE", thumbnail_url: "https://mock.invalid/3-thumb.jpg" },
          ],
        },
      }),
    );
    expect(r.ok && r.media.mediaUrl).toBeNull();
    expect(r.ok && r.media.childUrls).toEqual([
      "https://mock.invalid/1.jpg",
      "https://mock.invalid/3-thumb.jpg",
    ]);
  });
});

describe("sync planning and duplicate prevention", () => {
  it("imports everything privately by default and publishes only what the artist selected", () => {
    const posts = [0, 1, 2].map((i) => makeMockPost(i));
    const plan = planSync({
      connection: connection(),
      existing: [],
      fetched: posts,
      fetchComplete: true,
      selectedExternalIds: ["mock_0001"],
    });
    const rows = applyPlan([], plan, connection(), NOW, newId);
    expect(rows.map((r) => [r.externalMediaId, r.status])).toEqual([
      ["mock_0000", "CANDIDATE"],
      ["mock_0001", "PUBLISHED"],
      ["mock_0002", "CANDIDATE"],
    ]);
    const visible = rows.filter((r) => isPubliclyVisible(r, connection()));
    expect(visible.map((r) => r.externalMediaId)).toEqual(["mock_0001"]);
  });

  it("does not duplicate rows when the same sync runs twice or is interrupted and resumed", async () => {
    const graph = createMockGraph(Array.from({ length: 12 }, (_, i) => makeMockPost(i)), 5);
    const conn = connection();

    // First run is interrupted after 1 page: partial data, fetchComplete=false.
    graph.failAfterPages = 1;
    const partial = await fetchAllMedia(graph);
    expect(partial.fetchComplete).toBe(false);
    let rows = applyPlan(
      [],
      planSync({ connection: conn, existing: [], fetched: partial.media, fetchComplete: partial.fetchComplete }),
      conn,
      NOW,
      newId,
    );
    expect(rows).toHaveLength(5);

    // Resume with a fresh graph that succeeds, twice.
    const full = createMockGraph(Array.from({ length: 12 }, (_, i) => makeMockPost(i)), 5);
    for (let run = 0; run < 2; run += 1) {
      const res = await fetchAllMedia(full);
      expect(res.fetchComplete).toBe(true);
      rows = applyPlan(
        rows,
        planSync({ connection: conn, existing: rows, fetched: res.media, fetchComplete: true }),
        conn,
        NOW,
        newId,
      );
    }
    expect(rows).toHaveLength(12);
    expect(new Set(rows.map((r) => r.externalMediaId)).size).toBe(12);
  });

  it("collapses duplicate ids inside one fetch batch", () => {
    const p = makeMockPost(0);
    const plan = planSync({ connection: connection(), existing: [], fetched: [p, p], fetchComplete: true });
    expect(plan.toCreate).toHaveLength(1);
    expect(plan.duplicatesInBatch).toEqual(["mock_0000"]);
  });

  it("an incomplete fetch never marks posts as removed", () => {
    const rows = applyPlan(
      [],
      planSync({ connection: connection(), existing: [], fetched: [makeMockPost(0), makeMockPost(1)], fetchComplete: true }),
      connection(),
      NOW,
      newId,
    );
    const plan = planSync({ connection: connection(), existing: rows, fetched: [makeMockPost(0)], fetchComplete: false });
    expect(plan.toMarkSourceRemoved).toEqual([]);
  });

  it("source deletion purges content and removes the post from public view", () => {
    const conn = connection();
    let rows = applyPlan(
      [],
      planSync({ connection: conn, existing: [], fetched: [makeMockPost(0), makeMockPost(1)], fetchComplete: true, selectedExternalIds: ["mock_0000", "mock_0001"] }),
      conn,
      NOW,
      newId,
    );
    rows = applyPlan(
      rows,
      planSync({ connection: conn, existing: rows, fetched: [makeMockPost(1)], fetchComplete: true }),
      conn,
      NOW,
      newId,
    );
    const removed = rows.find((r) => r.externalMediaId === "mock_0000")!;
    expect(removed.status).toBe("SOURCE_REMOVED");
    expect(removed.caption).toBeNull();
    expect(removed.mediaUrlCache).toBeNull();
    expect(isPubliclyVisible(removed, conn)).toBe(false);
    // A reappearing id is not silently republished.
    const again = planSync({ connection: conn, existing: rows, fetched: [makeMockPost(0)], fetchComplete: true });
    expect(again.toCreate).toHaveLength(0);
    expect(again.skipped[0].reason).toBe("PURGED_REQUIRES_RESELECT");
  });

  it("caption edits update the row but keep the original publish time", () => {
    const conn = connection();
    let rows = applyPlan([], planSync({ connection: conn, existing: [], fetched: [makeMockPost(3)], fetchComplete: true }), conn, NOW, newId);
    const later = new Date("2026-12-05T00:00:00Z");
    rows = applyPlan(
      rows,
      planSync({ connection: conn, existing: rows, fetched: [makeMockPost(3, { caption: "Edited #oilpainting" })], fetchComplete: true }),
      conn,
      later,
      newId,
    );
    expect(rows[0].hashtags).toEqual(["oilpainting"]);
    expect(rows[0].publishedAt.toISOString()).toBe("2026-11-27T12:00:00.000Z");
    expect(rows[0].lastSyncedAt).toEqual(later);
  });

  it("replaces a stored video file with the official thumbnail without a second row", () => {
    const conn = connection();
    const first = makeMockPost(2, { media_type: "VIDEO", media_url: "https://mock.invalid/clip.mp4", thumbnail_url: undefined });
    let rows = applyPlan([], planSync({ connection: conn, existing: [], fetched: [first], fetchComplete: true }), conn, NOW, newId);
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("CANDIDATE");
    expect(rows[0].mediaUrlCache).toBeNull();
    const publishedAt = rows[0].publishedAt.toISOString();
    const refreshed = makeMockPost(2, {
      media_type: "VIDEO",
      media_url: "https://mock.invalid/clip.mp4",
      thumbnail_url: "https://mock.invalid/clip-thumb.jpg",
    });
    const plan = planSync({ connection: conn, existing: rows, fetched: [refreshed], fetchComplete: true });
    expect(plan.toCreate).toHaveLength(0);
    rows = applyPlan(rows, plan, conn, NOW, newId);
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("CANDIDATE");
    expect(rows[0].mediaUrlCache).toBe("https://mock.invalid/clip-thumb.jpg");
    expect(rows[0].publishedAt.toISOString()).toBe(publishedAt);
    expect(rows[0].promotionKind).toBeNull();
  });
});

describe("sync modes", () => {
  it("TAGGED publishes only posts carrying a configured tag", () => {
    const conn = connection({ syncMode: "TAGGED", syncTags: ["#ROBpublic"] });
    const plan = planSync({
      connection: conn,
      existing: [],
      fetched: [makeMockPost(0, { caption: "Show #robpublic" }), makeMockPost(1, { caption: "Lunch" })],
      fetchComplete: true,
    });
    expect(plan.toCreate.map((c) => c.status)).toEqual(["PUBLISHED", "CANDIDATE"]);
    expect(plan.toCreate[0].publishReason).toBe("TAG_RULE");
  });

  it("ALL_NEW never auto-publishes the backfill from before opt-in", () => {
    const conn = connection({ syncMode: "ALL_NEW", autoSyncSince: new Date("2026-11-30T00:00:00Z") });
    const plan = planSync({
      connection: conn,
      existing: [],
      fetched: [makeMockPost(0), makeMockPost(1), makeMockPost(10)],
      fetchComplete: true,
    });
    expect(plan.toCreate.map((c) => [c.media.externalMediaId, c.status])).toEqual([
      ["mock_0000", "PUBLISHED"],
      ["mock_0001", "CANDIDATE"],
      ["mock_0010", "CANDIDATE"],
    ]);
  });

  it("ALL_NEW without an opt-in moment publishes nothing", () => {
    const plan = planSync({ connection: connection({ syncMode: "ALL_NEW" }), existing: [], fetched: [makeMockPost(0)], fetchComplete: true });
    expect(plan.toCreate[0].status).toBe("CANDIDATE");
  });
});

describe("connection lifecycle and Selected Works separation", () => {
  it("disconnect purges Instagram content and hides everything", () => {
    const conn = connection();
    const rows = applyPlan(
      [],
      planSync({ connection: conn, existing: [], fetched: [makeMockPost(0)], fetchComplete: true, selectedExternalIds: ["mock_0000"] }),
      conn,
      NOW,
      newId,
    );
    const after = applyDisconnect(rows, NOW);
    expect(after[0].status).toBe("DISCONNECTED");
    expect(after[0].caption).toBeNull();
    expect(isPubliclyVisible(after[0], { ...conn, status: "DISCONNECTED" })).toBe(false);
    // Even a stale PUBLISHED row is hidden when the connection is not ACTIVE.
    expect(isPubliclyVisible(rows[0], { ...conn, status: "REVOKED" })).toBe(false);
  });

  it("keeps artist-uploaded originals and unpublishes Instagram references on disconnect", () => {
    const base = { promotedArtworkId: null, promotionKind: null } as Pick<SyncedMediaRow, "promotedArtworkId" | "promotionKind">;
    const mk = (id: string, extra: Partial<SyncedMediaRow>): SyncedMediaRow => ({
      id, connectionId: "conn1", artistProfileId: "artist1", externalMediaId: id, permalink: "x", publishedAt: NOW,
      mediaType: "IMAGE", caption: "c", hashtags: [], mediaUrlCache: "u", mediaUrlFetchedAt: NOW, childUrlCache: [],
      status: "PUBLISHED", moderation: "OK", publishReason: "ARTIST_SELECTED", consentedAt: NOW, lastSyncedAt: NOW, ...base, ...extra,
    });
    const effect = planDisconnect([
      mk("a", { promotedArtworkId: "art-own", promotionKind: "ARTIST_UPLOADED_ORIGINAL" }),
      mk("b", { promotedArtworkId: "art-ref", promotionKind: "INSTAGRAM_REFERENCE" }),
      mk("c", {}),
    ]);
    expect(effect.artworksToKeep).toEqual(["art-own"]);
    expect(effect.artworksToUnpublish).toEqual(["art-ref"]);
    expect(effect.mediaRowsToPurge).toEqual(["a", "b", "c"]);
  });

  it("reported or blocked posts are not visible", () => {
    const conn = connection();
    const [row] = applyPlan([], planSync({ connection: conn, existing: [], fetched: [makeMockPost(0)], fetchComplete: true, selectedExternalIds: ["mock_0000"] }), conn, NOW, newId);
    expect(isPubliclyVisible({ ...row, moderation: "BLOCKED" }, conn)).toBe(false);
    expect(isPubliclyVisible({ ...row, status: "HIDDEN" }, conn)).toBe(false);
  });

  it("expires cached CDN URLs", () => {
    const [row] = applyPlan([], planSync({ connection: connection(), existing: [], fetched: [makeMockPost(0)], fetchComplete: true }), connection(), NOW, newId);
    expect(needsMediaRefresh(row, new Date(NOW.getTime() + 60_000))).toBe(false);
    expect(needsMediaRefresh(row, new Date(NOW.getTime() + 7 * 3600_000))).toBe(true);
    expect(needsMediaRefresh({ ...row, mediaUrlCache: null }, NOW)).toBe(true);
  });
});

describe("Discover query", () => {
  const items: DiscoverItem[] = [
    { id: "i1", source: "INSTAGRAM", publishedAt: new Date("2026-11-30T10:00:00Z"), caption: "Ink study", hashtags: ["drawing"], medium: "Drawing", artistName: "Han", artistCity: "Seoul", artistCountry: "KR" },
    { id: "i2", source: "ROB", publishedAt: new Date("2026-11-30T11:00:00Z"), caption: "Oil", hashtags: ["painting"], medium: "Painting", artistName: "Mina", artistCity: "Berlin", artistCountry: "DE" },
    { id: "i3", source: "INSTAGRAM", publishedAt: new Date("2026-11-30T10:00:00Z"), caption: "Pencil", hashtags: ["drawing"], medium: "Drawing", artistName: "Jo", artistCity: "Seoul", artistCountry: "KR" },
    { id: "i4", source: "INSTAGRAM", publishedAt: new Date("2020-01-01T00:00:00Z"), caption: "Old drawing imported today", hashtags: ["drawing"], medium: "Drawing", artistName: "Han", artistCity: "Seoul", artistCountry: "KR" },
  ];

  it("sorts by original publish time with a stable tiebreak, old imports sink", () => {
    const { items: out } = queryDiscover(items, {});
    expect(out.map((i) => i.id)).toEqual(["i2", "i3", "i1", "i4"]);
    expect(compareNewestFirst(items[0], items[2])).toBeGreaterThan(0); // i1 after i3 on tie (id desc)
  });

  it("combines medium and activity location", () => {
    const { items: out } = queryDiscover(items, { medium: "drawing", location: "seoul" });
    expect(out.map((i) => i.id)).toEqual(["i3", "i1", "i4"]);
    expect(queryDiscover(items, { tag: "#Painting" }).items.map((i) => i.id)).toEqual(["i2"]);
    expect(queryDiscover(items, { keyword: "pencil" }).items.map((i) => i.id)).toEqual(["i3"]);
    expect(queryDiscover(items, { artistName: "mina" }).items.map((i) => i.id)).toEqual(["i2"]);
  });

  it("paginates without repeats or gaps, including across ties", () => {
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page: ReturnType<typeof queryDiscover> = queryDiscover(items, {}, { limit: 1, cursor });
      seen.push(...page.items.map((i) => i.id));
      cursor = page.nextCursor;
    } while (cursor);
    expect(seen).toEqual(["i2", "i3", "i1", "i4"]);
  });

  it("round-trips cursors and rejects garbage", () => {
    const c = encodeCursor({ publishedAt: new Date("2026-01-01T00:00:00Z"), id: "a|b" });
    expect(decodeCursor(c)).toEqual({ publishedAt: new Date("2026-01-01T00:00:00Z"), id: "a|b" });
    expect(decodeCursor("!!!")).toBeNull();
    expect(keysetWhere(null)).toEqual({});
    expect(keysetWhere({ publishedAt: NOW, id: "z" }).OR).toHaveLength(2);
  });

  it("has no ranking-signal fields on DiscoverItem", () => {
    const keys = Object.keys(items[0]);
    expect(keys.some((k) => /like|follower|boost|paid|score/i.test(k))).toBe(false);
  });
});

describe("security helpers", () => {
  const key = crypto.randomBytes(32).toString("base64");

  it("encrypts tokens and detects tampering", () => {
    const blob = encryptToken("IGQ-secret-token", key);
    expect(blob).not.toContain("IGQ-secret-token");
    expect(decryptToken(blob, key)).toBe("IGQ-secret-token");
    expect(encryptToken("IGQ-secret-token", key)).not.toBe(blob); // fresh IV
    const parts = blob.split(".");
    parts[3] = Buffer.from("tampered").toString("base64url");
    expect(() => decryptToken(parts.join("."), key)).toThrow();
    expect(() => encryptToken("x", "short")).toThrow();
    expect(() => encryptToken("x", undefined)).toThrow();
  });

  it("refreshes tokens only inside the window and never before 24h of age", () => {
    const issued = new Date("2026-10-01T00:00:00Z");
    const expires = new Date(issued.getTime() + 60 * 86400_000);
    expect(shouldRefreshToken(issued, expires, new Date("2026-10-10T00:00:00Z"))).toBe(false);
    expect(shouldRefreshToken(issued, expires, new Date("2026-11-27T00:00:00Z"))).toBe(true);
    expect(shouldRefreshToken(issued, expires, new Date("2026-12-05T00:00:00Z"))).toBe(false);
    const fresh = new Date("2026-11-30T00:00:00Z");
    expect(shouldRefreshToken(fresh, new Date(fresh.getTime() + 3 * 86400_000), new Date(fresh.getTime() + 3600_000))).toBe(false);
  });

  it("verifies OAuth state for the right user, once fresh", () => {
    const s = signOAuthState("user1", "secret", NOW);
    expect(verifyOAuthState(s, "user1", "secret", new Date(NOW.getTime() + 60_000))).toBe(true);
    expect(verifyOAuthState(s, "user2", "secret", NOW)).toBe(false);
    expect(verifyOAuthState(s, "user1", "other", NOW)).toBe(false);
    expect(verifyOAuthState(s, "user1", "secret", new Date(NOW.getTime() + 11 * 60_000))).toBe(false);
    expect(verifyOAuthState("junk", "user1", "secret", NOW)).toBe(false);
  });

  it("keeps an allowlisted locale inside signed OAuth state", () => {
    expect(normalizeOAuthLocale("en")).toBe("en");
    expect(normalizeOAuthLocale("https://evil.example")).toBeNull();
    const withLocale = signOAuthState("user1", "secret", NOW, "en");
    expect(readSignedOAuthState(withLocale, "secret", NOW)).toEqual({ userId: "user1", locale: "en" });
    const withoutLocale = signOAuthState("user1", "secret", NOW);
    expect(readSignedOAuthState(withoutLocale, "secret", NOW)).toEqual({ userId: "user1", locale: null });
    expect(verifyOAuthState(withLocale, "user1", "secret", NOW)).toBe(true);
  });

  it("builds a minimum-scope authorize URL", () => {
    const u = new URL(buildAuthorizeUrl({ clientId: "123", redirectUri: "https://example.test/cb", state: "s" }));
    expect(u.searchParams.get("scope")).toBe("instagram_business_basic");
    expect(u.searchParams.get("response_type")).toBe("code");
  });

  it("accepts only correctly signed deauthorize / deletion requests", () => {
    const payload = Buffer.from(JSON.stringify({ algorithm: "HMAC-SHA256", user_id: "42" })).toString("base64url");
    const sig = crypto.createHmac("sha256", "appsecret").update(payload).digest("base64url");
    expect(parseSignedRequest(`${sig}.${payload}`, "appsecret")).toEqual({ userId: "42" });
    expect(parseSignedRequest(`${sig}.${payload}`, "wrong")).toBeNull();
    expect(parseSignedRequest("bad", "appsecret")).toBeNull();
  });
});

function signedMetaRequest(userId: string): string {
  const payload = Buffer.from(JSON.stringify({ algorithm: "HMAC-SHA256", user_id: userId })).toString("base64url");
  const sig = crypto.createHmac("sha256", "mock_app_secret_dev_only").update(payload).digest("base64url");
  return `${sig}.${payload}`;
}

function storedConnection(): StoredConnection {
  return {
    id: "conn-del",
    artistProfileId: "artist-del",
    igUserId: "ig-del",
    igUsername: "kept_name",
    accountType: "Media_Creator",
    status: "ACTIVE",
    syncMode: "SELECTED_ONLY",
    syncTags: [],
    autoSyncSince: null,
    tokenCipher: "secret-token",
    tokenIssuedAt: NOW,
    tokenExpiresAt: NOW,
    connectedAt: NOW,
    lastSyncAt: null,
    lastSyncError: null,
    disconnectedAt: null,
  };
}

function storedMedia(): StoredMedia {
  return {
    id: "media-del",
    connectionId: "conn-del",
    artistProfileId: "artist-del",
    externalMediaId: "1865",
    permalink: "https://www.instagram.com/p/abc/",
    publishedAt: NOW,
    mediaType: "IMAGE",
    caption: "secret caption",
    hashtags: ["art"],
    mediaUrlCache: "https://cdn.example/a.jpg",
    mediaUrlFetchedAt: NOW,
    childUrlCache: [],
    status: "PUBLISHED",
    moderation: "OK",
    publishReason: "ARTIST_SELECTED",
    consentedAt: NOW,
    importedAt: NOW,
    lastSyncedAt: NOW,
    promotedArtworkId: null,
    promotionKind: null,
  };
}

describe("Meta deletion is not a disconnect", () => {
  it("deletes Meta-sourced rows and only then marks the request complete", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("INSTAGRAM_MOCK_OAUTH", "1");
    vi.stubEnv("INSTAGRAM_TEST_HOST", "");
    try {
      const store = new MemoryInstagramStore();
      await store.upsertConnection(storedConnection());
      await store.replaceMediaForConnection("conn-del", [storedMedia()]);
      const result = await handleDataDeletion(store, signedMetaRequest("ig-del"), NOW);
      expect(result.ok).toBe(true);
      expect(await store.getConnectionByIgUser("ig-del")).toBeNull();
      expect(await store.listMedia("conn-del")).toEqual([]);
      const row = await store.getDeletionByCode(result.ok ? result.confirmation_code : "");
      expect(row?.status).toBe("COMPLETED");
      expect(row?.igUserId).toBeNull();
      const again = await handleDataDeletion(store, signedMetaRequest("ig-del"), NOW);
      expect(again.ok).toBe(true);
      expect(again.ok && again.confirmation_code).not.toBe(result.ok ? result.confirmation_code : "");
      expect(await store.getConnectionByIgUser("ig-del")).toBeNull();
      const second = await store.getDeletionByCode(again.ok ? again.confirmation_code : "");
      expect(second?.status).toBe("COMPLETED");
      expect(second?.igUserId).toBeNull();
      expect(result.ok && result.url).toContain("/data-deletion/status?code=");
      expect(deletionStatusUrl("abc")).toContain("/data-deletion/status?code=abc");
      const readable = deletionStatusSections({ kind: "completed" }).flatMap((section) => section.body).join(" ");
      expect(readable).toContain("was deleted");
      expect(readable).not.toContain("ig-del");
      expect(deletionStatusSections({ kind: "received" }).flatMap((section) => section.body).join(" ")).toContain("not complete");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("leaves the request received when Meta-sourced rows cannot be deleted", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("INSTAGRAM_MOCK_OAUTH", "1");
    vi.stubEnv("INSTAGRAM_TEST_HOST", "");
    try {
      const store = new MemoryInstagramStore();
      await store.upsertConnection(storedConnection());
      store.eraseMetaPlatformData = async () => {
        throw new Error("erase_failed");
      };
      const result = await handleDataDeletion(store, signedMetaRequest("ig-del"), NOW);
      expect(result.ok).toBe(true);
      expect(await store.getConnectionByIgUser("ig-del")).not.toBeNull();
      const row = await store.getDeletionByCode(result.ok ? result.confirmation_code : "");
      expect(row?.status).toBe("RECEIVED");
      expect(row?.completedAt).toBeNull();
      expect(row?.igUserId).toBe("ig-del");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("keeps the connection and post identifier after a disconnect", async () => {
    const store = new MemoryInstagramStore();
    await store.upsertConnection(storedConnection());
    await store.replaceMediaForConnection("conn-del", [storedMedia()]);
    await disconnectArtist(store, "artist-del", NOW);
    const conn = await store.getConnectionByIgUser("ig-del");
    const media = await store.listMedia("conn-del");
    expect(conn?.status).toBe("DISCONNECTED");
    expect(conn?.tokenCipher).toBeNull();
    expect(conn?.igUsername).toBe("kept_name");
    expect(media[0]?.permalink).toBe("https://www.instagram.com/p/abc/");
    expect(media[0]?.caption).toBeNull();
    expect(media[0]?.externalMediaId).toBe("1865");
  });
});
