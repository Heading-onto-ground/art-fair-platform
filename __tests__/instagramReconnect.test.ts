import crypto from "crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runAutomaticSyncBatch } from "@/lib/instagram/autoSync";
import { reviewInstagramConnectCopy } from "@/lib/instagram/connectCopy";
import { connectFromOAuthCode, runManualSync } from "@/lib/instagram/connectionService";
import {
  MemoryDeletionLedger,
  assertIndependentLedgerUrl,
  createQueryDeletionLedger,
  deletionFingerprint,
  reapplyDeletionHolds,
} from "@/lib/instagram/deletionLedger";
import { handleDataDeletion } from "@/lib/instagram/metaCallbacks";
import { excludeHeldInstagramPosts } from "@/lib/instagram/publicFeed";
import { MemoryInstagramStore } from "@/lib/instagram/store/memory";
import type { StoredConnection, StoredMedia } from "@/lib/instagram/store/types";

const NOW = new Date("2026-12-10T00:00:00Z");

function connection(over: Partial<StoredConnection> = {}): StoredConnection {
  return {
    id: "conn-review",
    artistProfileId: "artist-review",
    igUserId: "mock_ig_1wh13",
    igUsername: "1wh13",
    accountType: "Media_Creator",
    status: "ACTIVE",
    syncMode: "SELECTED_ONLY",
    syncTags: ["#drawing"],
    autoSyncSince: null,
    tokenCipher: "keep-this-token",
    tokenIssuedAt: NOW,
    tokenExpiresAt: null,
    connectedAt: NOW,
    lastSyncAt: NOW,
    lastSyncError: null,
    disconnectedAt: null,
    ...over,
  };
}

function media(): StoredMedia {
  return {
    id: "media-review",
    connectionId: "conn-review",
    artistProfileId: "artist-review",
    externalMediaId: "post-1",
    permalink: "https://www.instagram.com/p/reviewpost/",
    publishedAt: NOW,
    mediaType: "IMAGE",
    caption: "Keep #art",
    hashtags: ["art"],
    mediaUrlCache: null,
    mediaUrlFetchedAt: null,
    childUrlCache: [],
    status: "PUBLISHED",
    moderation: "OK",
    publishReason: "ARTIST_SELECTED",
    consentedAt: NOW,
    importedAt: NOW,
    lastSyncedAt: NOW,
    promotedArtworkId: null,
    promotionKind: "INSTAGRAM_REFERENCE",
  };
}

function signed(userId: string): string {
  const payload = Buffer.from(JSON.stringify({ algorithm: "HMAC-SHA256", user_id: userId })).toString("base64url");
  const sig = crypto.createHmac("sha256", "mock_app_secret_dev_only").update(payload).digest("base64url");
  return `${sig}.${payload}`;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("review reconnect copy", () => {
  it("names the Facebook action and offers reconnect outside the review host", () => {
    expect(reviewInstagramConnectCopy(false, false, false)?.label).toBe("Connect Instagram");
    expect(reviewInstagramConnectCopy(false, true, true)?.label).toBe("Instagram 재연결");
    expect(reviewInstagramConnectCopy(true, false, true)?.label).toBe("Facebook으로 Instagram 연결");
    expect(reviewInstagramConnectCopy(true, false, false)?.label).toBe("Connect Instagram with Facebook");
    const reconnect = reviewInstagramConnectCopy(true, true, true);
    expect(reconnect?.label).toBe("Facebook으로 Instagram 재연결");
    expect(reconnect?.hint).toContain("기존 연결");
    expect(reviewInstagramConnectCopy(true, true, false)?.label).toBe("Reconnect Instagram with Facebook");
  });
});

describe("review reconnect keeps the current account", () => {
  it("replaces only the token when the same Instagram account returns", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("INSTAGRAM_MOCK_OAUTH", "1");
    vi.stubEnv("INSTAGRAM_TEST_HOST", "");
    vi.stubEnv("INSTAGRAM_LOGIN_PROVIDER", "instagram_login");
    vi.stubEnv("NEXT_PUBLIC_REVIEW_HOST", "1");
    const store = new MemoryInstagramStore();
    await store.upsertConnection(connection());
    await store.replaceMediaForConnection("conn-review", [media()]);
    const row = await connectFromOAuthCode(store, {
      artistProfileId: "artist-review",
      code: "mock_oauth_success",
      now: NOW,
    });
    expect(row.id).toBe("conn-review");
    expect(row.igUserId).toBe("mock_ig_1wh13");
    expect(row.syncMode).toBe("SELECTED_ONLY");
    expect(row.syncTags).toEqual(["#drawing"]);
    expect(row.connectedAt).toEqual(NOW);
    const kept = await store.listMedia("conn-review");
    expect(kept[0]?.status).toBe("PUBLISHED");
    expect(kept[0]?.publishReason).toBe("ARTIST_SELECTED");
    expect(kept[0]?.promotionKind).toBe("INSTAGRAM_REFERENCE");
    expect(kept[0]?.caption).toBe("Keep #art");
  });

  it("keeps the saved connection when Facebook returns a different Instagram account", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("INSTAGRAM_MOCK_OAUTH", "1");
    vi.stubEnv("INSTAGRAM_TEST_HOST", "");
    vi.stubEnv("INSTAGRAM_LOGIN_PROVIDER", "instagram_login");
    vi.stubEnv("NEXT_PUBLIC_REVIEW_HOST", "1");
    const store = new MemoryInstagramStore();
    await store.upsertConnection(connection());
    await store.replaceMediaForConnection("conn-review", [media()]);
    await expect(
      connectFromOAuthCode(store, { artistProfileId: "artist-review", code: "mock_other", now: NOW }),
    ).rejects.toThrow("instagram_account_mismatch");
    const kept = await store.getConnectionByArtist("artist-review");
    expect(kept?.tokenCipher).toBe("keep-this-token");
    expect(kept?.igUserId).toBe("mock_ig_1wh13");
    expect(kept?.lastSyncAt).toEqual(NOW);
    expect((await store.listMedia("conn-review"))[0]?.status).toBe("PUBLISHED");
  });
});

describe("deletion hold survives a restored database copy", () => {
  it("refuses a ledger stored on the same Neon endpoint", () => {
    expect(() =>
      assertIndependentLedgerUrl(
        "postgresql://user:pw@ep-example-pooler.neon.tech/ledger",
        "postgresql://user:pw@ep-example.neon.tech/v8_preview",
      ),
    ).toThrow("deletion_ledger_same_branch");
    expect(() =>
      assertIndependentLedgerUrl(
        "postgresql://user:pw@ep-other.neon.tech/ledger",
        "postgresql://user:pw@ep-example.neon.tech/v8_preview",
      ),
    ).not.toThrow();
  });

  it("stores only a fingerprint and can find it again", async () => {
    const calls: string[] = [];
    const rows = new Map<string, string>();
    const ledger = createQueryDeletionLedger(async (sql, params) => {
      calls.push(sql);
      if (sql.startsWith("INSERT")) rows.set(String(params[0]), String(params[1]));
      if (sql.startsWith("SELECT")) {
        return { rows: rows.has(String(params[0])) ? [{ ok: 1 }] : [] };
      }
      return { rows: [] };
    });
    await ledger.recordCompleted({ igUserId: "synthetic-ig", confirmationCode: "code-1", at: NOW });
    expect(await ledger.isHeld("synthetic-ig")).toBe(true);
    expect(await ledger.isHeld("someone-else")).toBe(false);
    expect([...rows.keys()]).toEqual([deletionFingerprint("synthetic-ig")]);
    expect(calls.join("\n")).not.toContain("synthetic-ig");
  });

  it("removes restored synthetic rows, hides them, and blocks sync", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("INSTAGRAM_MOCK_OAUTH", "1");
    vi.stubEnv("INSTAGRAM_TEST_HOST", "");
    vi.stubEnv("INSTAGRAM_LOGIN_PROVIDER", "instagram_login");
    const ledger = new MemoryDeletionLedger();
    const store = new MemoryInstagramStore();
    await store.upsertConnection(connection({ igUserId: "synthetic-ig", igUsername: "synthetic_artist" }));
    await store.replaceMediaForConnection("conn-review", [media()]);
    const backup = {
      connection: await store.getConnectionByArtist("artist-review"),
      media: await store.listMedia("conn-review"),
    };

    const deleted = await handleDataDeletion(store, signed("synthetic-ig"), NOW, ledger);
    expect(deleted.ok).toBe(true);
    expect(await store.getConnectionByIgUser("synthetic-ig")).toBeNull();
    expect((await store.getDeletionByCode(deleted.ok ? deleted.confirmation_code : ""))?.status).toBe("COMPLETED");
    expect(await ledger.isHeld("synthetic-ig")).toBe(true);

    await store.upsertConnection(backup.connection!);
    await store.replaceMediaForConnection("conn-review", backup.media);
    expect(await store.getConnectionByIgUser("synthetic-ig")).not.toBeNull();
    expect((await store.listMedia("conn-review"))[0]?.status).toBe("PUBLISHED");

    const visible = await excludeHeldInstagramPosts(
      [{ id: "post-1", igUserId: "synthetic-ig", permalink: "https://www.instagram.com/p/reviewpost/" }],
      (igUserId) => ledger.isHeld(igUserId),
    );
    expect(visible).toEqual([]);
    expect(await reapplyDeletionHolds(store, ledger)).toBe(1);
    expect(await store.getConnectionByIgUser("synthetic-ig")).toBeNull();
    expect(await store.listMedia("conn-review")).toEqual([]);

    await store.upsertConnection(backup.connection!);
    await expect(
      runManualSync(store, "artist-review", { now: NOW, deletionLedger: ledger }),
    ).rejects.toThrow("deletion_hold");
    expect((await store.listMedia("conn-review"))).toEqual([]);
    const batch = await runAutomaticSyncBatch({
      connections: [{ ...backup.connection!, lastSyncAt: null }],
      now: NOW,
      enabled: true,
      sync: async () => {
        throw new Error("deletion_hold");
      },
      markConnection: async () => {
        throw new Error("should_not_mark");
      },
    });
    expect(batch.results[0]?.outcome).toBe("deletion_hold");
    expect(batch.ran).toBe(0);
  });

  it("does not mark deletion complete when the independent ledger cannot be written", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("INSTAGRAM_MOCK_OAUTH", "1");
    vi.stubEnv("INSTAGRAM_TEST_HOST", "");
    const ledger: MemoryDeletionLedger = new MemoryDeletionLedger();
    ledger.recordCompleted = async () => {
      throw new Error("ledger_unavailable");
    };
    const store = new MemoryInstagramStore();
    await store.upsertConnection(connection({ igUserId: "synthetic-ig" }));
    const result = await handleDataDeletion(store, signed("synthetic-ig"), NOW, ledger);
    expect(result.ok).toBe(true);
    const row = await store.getDeletionByCode(result.ok ? result.confirmation_code : "");
    expect(row?.status).toBe("RECEIVED");
    expect(row?.igUserId).toBe("synthetic-ig");
  });
});
