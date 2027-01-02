import { readFileSync } from "fs";
import { resolve } from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { autoSyncStartDecision, createCallMeter, createMemoryUsageLedger, readDailyCallCap } from "@/lib/instagram/apiBudget";
import {
  AUTO_SYNC_PAGE,
  AUTO_SYNC_TARGET_INTERVAL_MS,
  ESTIMATED_CALLS_PER_AUTO_RUN,
  autoSyncEnabled,
  backoffDelayMs,
  classifySyncError,
  estimateDailyCalls,
  isAutoSyncCandidate,
  nextSyncAt,
  pageMayHaveGap,
  runAutomaticSyncBatch,
} from "@/lib/instagram/autoSync";
import { connectFromOAuthCode, runManualSync } from "@/lib/instagram/connectionService";
import { createMemorySyncLock, createRowSyncLock, resetAutoSyncLocks } from "@/lib/instagram/syncLock";
import { MemoryInstagramStore } from "@/lib/instagram/store/memory";
import { estimateHistoricalImport } from "@/lib/instagram/historicalImport";
import { applyPlan } from "@/lib/instagram/applyPlan";
import { planSync } from "@/lib/instagram/syncPlanner";
import { makeMockPost } from "@/lib/instagram/mockGraph";
import { graphMediaFailure } from "@/lib/instagram/providers/graphClients";
import { instagramPublicFeedEnabled } from "@/lib/discover/contentSource";
import { isCronAuthorized } from "@/lib/cronAuth";
import { DEFAULT_SYNC_MODE, type ConnectionRow } from "@/lib/instagram/types";
import type { StoredConnection } from "@/lib/instagram/store/types";

const NOW = new Date("2026-12-03T00:00:00Z");

function connection(over: Partial<StoredConnection> = {}): StoredConnection {
  return {
    id: "c1",
    artistProfileId: "ap1",
    igUserId: "17841438818770705",
    igUsername: "1wh13",
    accountType: "Media_Creator",
    status: "ACTIVE",
    syncMode: "SELECTED_ONLY",
    syncTags: [],
    autoSyncSince: null,
    tokenCipher: "v1.present",
    tokenIssuedAt: NOW,
    tokenExpiresAt: null,
    connectedAt: NOW,
    lastSyncAt: null,
    lastSyncError: null,
    disconnectedAt: null,
    ...over,
  };
}

function row(over: Partial<ConnectionRow> = {}): ConnectionRow {
  return {
    id: "c1",
    artistProfileId: "ap1",
    igUserId: "17841438818770705",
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

afterEach(() => resetAutoSyncLocks());

describe("automatic sync gate", () => {
  it("stays off unless the flag is explicitly on, and is not on the Vercel schedule", () => {
    expect(autoSyncEnabled({})).toBe(false);
    expect(autoSyncEnabled({ INSTAGRAM_AUTO_SYNC: "on" })).toBe(true);
    const vercel = JSON.parse(readFileSync(resolve("vercel.json"), "utf8")) as { crons: { path: string }[] };
    expect(vercel.crons.some((cron) => cron.path.includes("instagram"))).toBe(false);
    expect(ESTIMATED_CALLS_PER_AUTO_RUN).toBe(1);
    expect(AUTO_SYNC_TARGET_INTERVAL_MS).toBe(60 * 60 * 1000);
    expect(AUTO_SYNC_PAGE).toEqual({ maxPages: 1, maxMedia: 25 });
  });

  it("does not call sync while disabled", async () => {
    let calls = 0;
    const result = await runAutomaticSyncBatch({
      connections: [connection()],
      now: NOW,
      enabled: false,
      sync: async () => {
        calls += 1;
        return { imported: 0, fetchComplete: true };
      },
      markConnection: async () => undefined,
    });
    expect(result.ran).toBe(0);
    expect(calls).toBe(0);
  });

  it("skips a recent success and a disconnected or expired account", () => {
    expect(isAutoSyncCandidate(connection({ lastSyncAt: new Date(NOW.getTime() - 30 * 60 * 1000) }), NOW)).toBe(false);
    expect(isAutoSyncCandidate(connection({ lastSyncAt: new Date(NOW.getTime() - 60 * 60 * 1000) }), NOW)).toBe(true);
    expect(nextSyncAt(connection({ lastSyncAt: new Date(NOW.getTime() - 30 * 60 * 1000) }), NOW)?.toISOString()).toBe(
      new Date(NOW.getTime() + 30 * 60 * 1000).toISOString(),
    );
    expect(nextSyncAt(connection({ status: "DISCONNECTED", disconnectedAt: NOW }), NOW)).toBeNull();
    expect(isAutoSyncCandidate(connection({ status: "DISCONNECTED", disconnectedAt: NOW }), NOW)).toBe(false);
    expect(isAutoSyncCandidate(connection({ status: "TOKEN_EXPIRED" }), NOW)).toBe(false);
    expect(isAutoSyncCandidate(connection({ tokenCipher: null }), NOW)).toBe(false);
  });

  it("backs off after a rate limit and stops after an invalid token", async () => {
    expect(classifySyncError("token_invalid")).toBe("token_invalid");
    expect(classifySyncError("(#4) Application request limit reached")).toBe("rate_limited");
    expect(backoffDelayMs(2, 6 * 60 * 60 * 1000)).toBe(24 * 60 * 60 * 1000);
    const marked: StoredConnection[] = [];
    const limited = await runAutomaticSyncBatch({
      connections: [connection()],
      now: NOW,
      enabled: true,
      sync: async () => {
        throw new Error("application request limit");
      },
      markConnection: async (row) => {
        marked.push(row);
      },
    });
    expect(limited.results[0].outcome).toBe("rate_limited");
    expect(marked[0].status).toBe("ACTIVE");
    expect(marked[0].lastSyncError).toBe("retry:1 rate_limited");
    const expired = await runAutomaticSyncBatch({
      connections: [connection({ id: "c2", artistProfileId: "ap2" })],
      now: NOW,
      enabled: true,
      sync: async () => {
        throw new Error("token_invalid");
      },
      markConnection: async (row) => {
        marked.push(row);
      },
    });
    expect(expired.results[0].outcome).toBe("token_invalid");
    expect(marked[1].status).toBe("TOKEN_EXPIRED");
    expect(isAutoSyncCandidate(marked[1], new Date(NOW.getTime() + 24 * 60 * 60 * 1000))).toBe(false);
  });

  it("estimates the candidate cadence without treating it as a decision", () => {
    expect(estimateDailyCalls(100, 4)).toBe(400);
    expect(estimateDailyCalls(1, 4)).toBe(4);
    expect(estimateDailyCalls(10, 24)).toBe(240);
    expect(estimateDailyCalls(1000, 24)).toBe(24_000);
    expect(estimateDailyCalls(1000, 8)).toBe(8_000);
    expect(estimateDailyCalls(1000, 4)).toBe(4_000);
    expect(estimateDailyCalls(1000, 2)).toBe(2_000);
    expect(estimateDailyCalls(1000, 1)).toBe(1_000);
    expect(graphMediaFailure(400, { error: { code: 190 } }).message).toBe("token_invalid");
    expect(graphMediaFailure(429, {}).message).toBe("rate_limited");
  });

  it("runs one account at a time and recovers an abandoned lock", async () => {
    const lock = createMemorySyncLock();
    const held = await lock.tryAcquire("c1", NOW, 1_000);
    expect(held).not.toBeNull();
    const blocked = await runAutomaticSyncBatch({
      connections: [connection()],
      now: NOW,
      enabled: true,
      lock,
      sync: async () => ({ imported: 0, fetchComplete: true }),
      markConnection: async () => undefined,
    });
    expect(blocked.results[0].outcome).toBe("concurrent_skip");
    expect(blocked.ran).toBe(0);
    const recovered = await runAutomaticSyncBatch({
      connections: [connection()],
      now: new Date(NOW.getTime() + 1_000),
      enabled: true,
      lock,
      sync: async () => ({ imported: 0, fetchComplete: true }),
      markConnection: async () => undefined,
    });
    expect(recovered.results[0].outcome).toBe("synced");
    await lock.release("c1", held!.owner);
    expect(await lock.tryAcquire("c1", new Date(NOW.getTime() + 1_000))).not.toBeNull();
  });
});

describe("incremental sync and artwork policy", () => {
  it("adds a newer post without duplicating or publishing under SELECTED_ONLY", () => {
    expect(DEFAULT_SYNC_MODE).toBe("SELECTED_ONLY");
    const conn = row();
    let rows = applyPlan([], planSync({ connection: conn, existing: [], fetched: [makeMockPost(1)], fetchComplete: false }), conn, NOW, () => "row1");
    const again = planSync({
      connection: conn,
      existing: rows,
      fetched: [makeMockPost(0), makeMockPost(1)],
      fetchComplete: false,
    });
    expect(again.toCreate).toHaveLength(1);
    expect(again.toCreate[0].status).toBe("CANDIDATE");
    expect(again.toCreate[0].media.publishedAt.toISOString()).toBe("2026-11-30T12:00:00.000Z");
    rows = applyPlan(rows, again, conn, NOW, () => "row2");
    expect(rows).toHaveLength(2);
    expect(rows.every((item) => item.status === "CANDIDATE")).toBe(true);
    expect(pageMayHaveGap(25, false)).toBe(true);
    expect(pageMayHaveGap(3, true)).toBe(false);
  });

  it("does not delete posts that were outside the latest page", () => {
    const conn = row();
    const rows = applyPlan(
      [],
      planSync({ connection: conn, existing: [], fetched: [makeMockPost(0), makeMockPost(5)], fetchComplete: true }),
      conn,
      NOW,
      (() => {
        let n = 0;
        return () => `id${++n}`;
      })(),
    );
    const plan = planSync({ connection: conn, existing: rows, fetched: [makeMockPost(0)], fetchComplete: false });
    expect(plan.toMarkSourceRemoved).toEqual([]);
    expect(plan.toCreate).toHaveLength(0);
  });

  it("uses a configured hashtag as a candidate, not as public permission", () => {
    const conn = row({ syncMode: "TAGGED", syncTags: ["#robart"] });
    const plan = planSync({
      connection: conn,
      existing: [],
      fetched: [makeMockPost(0, { caption: "Work #robart" }), makeMockPost(1, { caption: "Lunch" })],
      fetchComplete: true,
    });
    expect(plan.toCreate.map((item) => item.status)).toEqual(["PUBLISHED", "CANDIDATE"]);
    expect(instagramPublicFeedEnabled({ INSTAGRAM_TEST_HOST: "1", DISCOVER_INSTAGRAM_PUBLIC_FEED: "on", META_USE_CASE_APPROVED: "yes" })).toBe(false);
  });
});

describe("distributed lock, cron auth, and call budget", () => {
  it("keeps #robart private while the account stays on direct selection", () => {
    const conn = row({ syncMode: "SELECTED_ONLY", syncTags: ["#robart"] });
    const plan = planSync({
      connection: conn,
      existing: [],
      fetched: [makeMockPost(0, { caption: "Work #robart", media_type: "IMAGE" })],
      fetchComplete: true,
    });
    expect(plan.toCreate[0].status).toBe("CANDIDATE");
    expect(plan.toCreate[0].publishReason).toBeNull();
    expect(plan.toCreate[0].media.hashtags).toContain("robart");
    expect(plan.toCreate[0].media.mediaType).toBe("IMAGE");
  });

  it("stops a manual sync while an automatic sync holds the account", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("INSTAGRAM_MOCK_OAUTH", "1");
    vi.stubEnv("INSTAGRAM_TEST_HOST", "");
    vi.stubEnv("INSTAGRAM_STORE", "");
    try {
      const store = new MemoryInstagramStore();
      await connectFromOAuthCode(store, { artistProfileId: "ap-lock", code: "mock_oauth_success" });
      const conn = (await store.getConnectionByArtist("ap-lock"))!;
      const lock = createMemorySyncLock();
      expect(await lock.tryAcquire(conn.id, NOW, 60_000)).not.toBeNull();
      await expect(runManualSync(store, "ap-lock", { lock, now: NOW })).rejects.toThrow("sync_in_progress");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("releases a row only for the owner that acquired it", async () => {
    let held: string | null = null;
    const lock = createRowSyncLock(async (kind, params) => {
      if (kind === "acquire") {
        if (held) return 0;
        held = params.owner;
        return 1;
      }
      if (held !== params.owner) return 0;
      held = null;
      return 1;
    });
    const first = await lock.tryAcquire("c1", NOW);
    expect(await lock.tryAcquire("c1", NOW)).toBeNull();
    await lock.release("c1", "other-server");
    expect(await lock.tryAcquire("c1", NOW)).toBeNull();
    await lock.release("c1", first!.owner);
    expect(await lock.tryAcquire("c1", NOW)).not.toBeNull();
  });

  it("blocks the third Graph call and records the two that were allowed", async () => {
    const meter = createCallMeter(2);
    meter.allow(1);
    meter.allow(1);
    expect(() => meter.allow(1)).toThrow("api_budget_exceeded");
    expect(meter.count).toBe(2);
    const ledger = createMemoryUsageLedger();
    await ledger.record({ connectionId: "c1", source: "auto", calls: meter.count, createdAt: NOW });
    expect(await ledger.usedSince(NOW)).toBe(2);
    expect(readDailyCallCap({})).toBeNull();
    expect(readDailyCallCap({ INSTAGRAM_DAILY_CALL_CAP: "2" })).toBe(2);
    expect(autoSyncStartDecision({ enabled: false, cap: 2, used: 0 })).toEqual({ run: false, reason: "disabled" });
    expect(autoSyncStartDecision({ enabled: true, cap: null, used: 0 })).toEqual({ run: false, reason: "daily_cap_unset" });
    expect(autoSyncStartDecision({ enabled: true, cap: 2, used: 2 })).toEqual({ run: false, reason: "api_budget" });
    expect(autoSyncStartDecision({ enabled: true, cap: 2, used: 0 })).toEqual({ run: true, remaining: 2 });
    const blocked = await runAutomaticSyncBatch({
      connections: [connection()],
      now: NOW,
      enabled: true,
      sync: async () => {
        throw new Error("api_budget_exceeded");
      },
      markConnection: async () => {
        throw new Error("budget must not rewrite the connection");
      },
    });
    expect(blocked.results[0].outcome).toBe("budget");
  });

  it("rejects an unauthorized cron call before the database is opened", () => {
    const route = readFileSync(resolve("app/api/cron/instagram-sync/route.ts"), "utf8");
    const authAt = route.indexOf("isCronAuthorized");
    const storeAt = route.indexOf("getInstagramStore");
    expect(authAt).toBeGreaterThan(-1);
    expect(storeAt).toBeGreaterThan(authAt);
    expect(route).toContain("allowAdminSession: false");
    expect(route).toContain("allowDevWithoutSecret: false");
    expect(route).toContain('blocked: "usage_ledger_required"');
    const vercel = JSON.parse(readFileSync(resolve("vercel.json"), "utf8")) as { crons: { path: string }[] };
    expect(vercel.crons.some((cron) => cron.path.includes("instagram"))).toBe(false);
    const previous = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "track-c-test-secret";
    const denied = isCronAuthorized(new Request("https://instagram-test.rob-roleofbridge.com/api/cron/instagram-sync"), {
      allowAdminSession: false,
      allowDevWithoutSecret: false,
    });
    const wrong = isCronAuthorized(
      new Request("https://instagram-test.rob-roleofbridge.com/api/cron/instagram-sync", {
        headers: { authorization: "Bearer wrong" },
      }),
      { allowAdminSession: false, allowDevWithoutSecret: false },
    );
    const allowed = isCronAuthorized(
      new Request("https://instagram-test.rob-roleofbridge.com/api/cron/instagram-sync", {
        headers: { authorization: "Bearer track-c-test-secret" },
      }),
      { allowAdminSession: false, allowDevWithoutSecret: false },
    );
    process.env.CRON_SECRET = previous;
    expect(denied).toBe(false);
    expect(wrong).toBe(false);
    expect(allowed).toBe(true);
  });
});

describe("historical import estimate", () => {
  it("reports the known 25 posts and refuses to invent the remaining pages", () => {
    const estimate = estimateHistoricalImport({ importedPosts: 25, morePagesKnown: true });
    expect(estimate.importedPages).toBe(1);
    expect(estimate.additionalPagesMinimum).toBe(1);
    expect(estimate.additionalPagesExact).toBeNull();
    expect(estimate.callsToFetchOneMorePage).toBe(2);
  });
});
