import crypto from "crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  connectFromOAuthCode,
  disconnectArtist,
  runManualSync,
  setMediaSelection,
} from "@/lib/instagram/connectionService";
import { resetInstagramStoreForTests } from "@/lib/instagram/store";
import { getMemoryInstagramStore, MemoryInstagramStore } from "@/lib/instagram/store/memory";
import { getMemoryUsageLedger, resetMemoryUsageLedger } from "@/lib/instagram/runtimeBudget";
import { encryptToken } from "@/lib/instagram/security";
import { loadInstagramConfig } from "@/lib/instagram/config";
import { handleDataDeletion, handleDeauthorize } from "@/lib/instagram/metaCallbacks";
import { MemoryDeletionLedger, getDeletionLedger } from "@/lib/instagram/deletionLedger";
import { instagramConnectionAllowed } from "@/lib/instagram/releaseGate";
import { GET as connect } from "@/app/api/instagram/connect/route";
import { GET as callback } from "@/app/api/instagram/callback/route";
import { POST as sync } from "@/app/api/instagram/sync/route";

vi.mock("@/lib/instagram/httpAuth", () => ({
  requireArtistProfile: async () => ({
    ok: true,
    artist: { id: "artist-a", artistId: "artist-a", userId: "user-a", role: "artist" },
  }),
}));

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("VERCEL_ENV", "");
  vi.stubEnv("INSTAGRAM_MOCK_OAUTH", "1");
  vi.stubEnv("INSTAGRAM_TEST_HOST", "");
  vi.stubEnv("INSTAGRAM_LOGIN_PROVIDER", "instagram_login");
  vi.stubEnv("INSTAGRAM_STORE", "");
  vi.stubEnv("INSTAGRAM_DAILY_CALL_CAP", "");
  vi.stubEnv("INSTAGRAM_DELETION_LEDGER_URL", "");
  vi.stubEnv("NEXT_PUBLIC_REVIEW_HOST", "");
  resetInstagramStoreForTests();
  resetMemoryUsageLedger();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function signed(userId: string): string {
  const payload = Buffer.from(JSON.stringify({ algorithm: "HMAC-SHA256", user_id: userId })).toString("base64url");
  const sig = crypto.createHmac("sha256", "mock_app_secret_dev_only").update(payload).digest("base64url");
  return `${sig}.${payload}`;
}

async function oauthRoundTrip(locale = "en") {
  const start = await connect(new NextRequest(`https://rob.test/api/instagram/connect?locale=${locale}`));
  const location = new URL(start.headers.get("location")!);
  const cookie = start.cookies.get("rob_instagram_oauth")?.value ?? "";
  const callbackUrl = new URL("https://rob.test/api/instagram/callback");
  callbackUrl.searchParams.set("code", location.searchParams.get("code") ?? "");
  callbackUrl.searchParams.set("state", location.searchParams.get("state") ?? "");
  return callback(
    new NextRequest(callbackUrl, {
      headers: { cookie: `rob_instagram_oauth=${cookie}` },
    }),
  );
}

describe("shared daily budget", () => {
  it("counts OAuth and initial sync and blocks reconnecting after the cap", async () => {
    vi.stubEnv("INSTAGRAM_DAILY_CALL_CAP", "2");
    const first = await oauthRoundTrip();
    expect(first.headers.get("location")).toContain("/en/artist/me?instagram=connected");
    expect(await getMemoryUsageLedger().usedSince(new Date(0))).toBe(2);

    const second = await oauthRoundTrip();
    expect(second.headers.get("location")).toContain("reason=api_budget_exceeded");
    expect(await getMemoryUsageLedger().usedSince(new Date(0))).toBe(2);

    const manual = await sync(
      new NextRequest("https://rob.test/api/instagram/sync", {
        method: "POST",
        body: JSON.stringify({}),
      }),
    );
    expect(manual.status).toBe(429);
    expect(await getMemoryUsageLedger().usedSince(new Date(0))).toBe(2);
  });

  it("keeps the connection but skips initial import when OAuth uses the last call", async () => {
    vi.stubEnv("INSTAGRAM_DAILY_CALL_CAP", "1");
    const response = await oauthRoundTrip();
    expect(response.headers.get("location")).toContain("sync_error=api_budget_exceeded");
    const store = getMemoryInstagramStore();
    const conn = await store.getConnectionByArtist("artist-a");
    expect(conn?.status).toBe("ACTIVE");
    expect(await store.listMedia(conn!.id)).toEqual([]);
  });

  it("allows only one of two concurrent reservations for the last call", async () => {
    const ledger = getMemoryUsageLedger();
    const entry = { connectionId: "c", source: "oauth" as const, calls: 1, createdAt: new Date() };
    const results = await Promise.all([ledger.reserve!(entry, 1), ledger.reserve!(entry, 1)]);
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it("counts real Facebook Login for Business requests before sending them", async () => {
    vi.stubEnv("INSTAGRAM_MOCK_OAUTH", "0");
    vi.stubEnv("INSTAGRAM_APP_ID", "app");
    vi.stubEnv("INSTAGRAM_APP_SECRET", "secret");
    vi.stubEnv("INSTAGRAM_TOKEN_ENC_KEY", Buffer.alloc(32, 3).toString("base64"));
    vi.stubEnv("INSTAGRAM_LOGIN_PROVIDER", "unified_login");
    vi.stubEnv("INSTAGRAM_CONFIG_ID", "config");
    vi.stubEnv("INSTAGRAM_DAILY_CALL_CAP", "4");
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        calls.push(new URL(url).pathname);
        if (url.includes("/oauth/access_token")) return Response.json({ access_token: "token" });
        if (url.includes("/assigned_instagram_accounts")) {
          return Response.json({ data: [{ id: "ig-real", username: "artist" }] });
        }
        if (url.includes("/me?")) return Response.json({ id: "fb-user" });
        if (url.includes("/media")) return Response.json({ data: [] });
        return new Response("{}", { status: 404 });
      }),
    );
    const store = new MemoryInstagramStore();
    const conn = await connectFromOAuthCode(store, { artistProfileId: "artist-a", code: "code" });
    expect(conn.metaUserId).toBe("fb-user");
    await runManualSync(store, "artist-a");
    expect(calls).toHaveLength(4);
    await expect(runManualSync(store, "artist-a")).rejects.toThrow("api_budget_exceeded");
    await expect(connectFromOAuthCode(store, { artistProfileId: "artist-a", code: "again" })).rejects.toThrow(
      "api_budget_exceeded",
    );
    expect(calls).toHaveLength(4);
  });
});

describe("OAuth language and state", () => {
  it("returns to the English works page and saves the language", async () => {
    const response = await oauthRoundTrip("en");
    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe("/en/artist/me");
    expect(location.searchParams.get("tab")).toBe("works");
    expect(response.cookies.get("rob_locale")?.value).toBe("en");
  });

  it("uses the saved language when the connect request has no locale", async () => {
    const start = await connect(
      new NextRequest("https://rob.test/api/instagram/connect", {
        headers: { cookie: "rob_locale=en" },
      }),
    );
    const location = new URL(start.headers.get("location")!);
    const state = location.searchParams.get("state")!;
    const payload = JSON.parse(Buffer.from(state.split(".")[0], "base64url").toString("utf8"));
    expect(payload.l).toBe("en");
  });

  it("rejects a callback that was not started in the same browser", async () => {
    const start = await connect(new NextRequest("https://rob.test/api/instagram/connect?locale=en"));
    const location = new URL(start.headers.get("location")!);
    const url = new URL("https://rob.test/api/instagram/callback");
    url.search = location.search;
    const response = await callback(new NextRequest(url));
    expect(response.headers.get("location")).toContain("reason=invalid_state");
    expect(await getMemoryInstagramStore().getConnectionByArtist("artist-a")).toBeNull();
  });
});

describe("token expiry, reconnect and ownership", () => {
  it("marks an expired token and allows the same artist to reconnect", async () => {
    const store = new MemoryInstagramStore();
    const conn = await connectFromOAuthCode(store, { artistProfileId: "artist-a", code: "mock_a" });
    await store.upsertConnection({ ...conn, tokenExpiresAt: new Date(Date.now() - 1000) });
    await expect(runManualSync(store, "artist-a")).rejects.toThrow("token_expired");
    expect((await store.getConnectionByArtist("artist-a"))?.status).toBe("TOKEN_EXPIRED");
    await connectFromOAuthCode(store, { artistProfileId: "artist-a", code: "mock_a" });
    expect((await store.getConnectionByArtist("artist-a"))?.status).toBe("ACTIVE");
  });

  it("marks a revoked token when Meta rejects a media request", async () => {
    const store = new MemoryInstagramStore();
    const conn = await connectFromOAuthCode(store, { artistProfileId: "artist-a", code: "mock_a" });
    vi.stubEnv("INSTAGRAM_MOCK_OAUTH", "0");
    vi.stubEnv("INSTAGRAM_APP_ID", "app");
    vi.stubEnv("INSTAGRAM_APP_SECRET", "secret");
    const key = Buffer.alloc(32, 3).toString("base64");
    vi.stubEnv("INSTAGRAM_TOKEN_ENC_KEY", key);
    await store.upsertConnection({ ...conn, tokenCipher: encryptToken("token", key) });
    expect(loadInstagramConfig()?.mockOAuth).toBe(false);
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: { code: 190 } }, { status: 400 })));
    await expect(runManualSync(store, "artist-a")).rejects.toThrow("token_invalid");
    expect((await store.getConnectionByArtist("artist-a"))?.status).toBe("TOKEN_EXPIRED");
  });

  it("reimports posts privately after disconnect and reconnect", async () => {
    const store = new MemoryInstagramStore();
    const conn = await connectFromOAuthCode(store, { artistProfileId: "artist-a", code: "mock_a" });
    await runManualSync(store, "artist-a");
    const first = (await store.listMedia(conn.id))[0];
    await setMediaSelection(store, "artist-a", [
      { externalMediaId: first.externalMediaId, publish: true, portfolioReference: true },
    ]);
    await disconnectArtist(store, "artist-a");
    await expect(
      setMediaSelection(store, "artist-a", [{ externalMediaId: first.externalMediaId, publish: true }]),
    ).rejects.toThrow("not_connected");

    await connectFromOAuthCode(store, { artistProfileId: "artist-a", code: "mock_a" });
    await runManualSync(store, "artist-a");
    const restored = await store.listMedia(conn.id);
    expect(restored.length).toBeGreaterThan(0);
    expect(restored.every((m) => m.status === "CANDIDATE" && m.promotionKind === null)).toBe(true);
    expect(new Set(restored.map((m) => m.externalMediaId)).size).toBe(restored.length);
  });

  it("prevents another artist from taking an active Instagram connection", async () => {
    const store = new MemoryInstagramStore();
    await connectFromOAuthCode(store, { artistProfileId: "artist-a", code: "mock_a" });
    await expect(
      connectFromOAuthCode(store, { artistProfileId: "artist-b", code: "mock_a" }),
    ).rejects.toThrow("instagram_account_already_connected");
    expect(await store.getConnectionByArtist("artist-b")).toBeNull();
  });

  it("does not restore posts when the artist disconnects during a sync", async () => {
    const store = new MemoryInstagramStore();
    const conn = await connectFromOAuthCode(store, { artistProfileId: "artist-a", code: "mock_a" });
    await runManualSync(store, "artist-a");
    const original = store.listMedia.bind(store);
    let disconnected = false;
    vi.spyOn(store, "listMedia").mockImplementation(async (id) => {
      const rows = await original(id);
      if (!disconnected) {
        disconnected = true;
        await disconnectArtist(store, "artist-a");
      }
      return rows;
    });
    await expect(runManualSync(store, "artist-a")).rejects.toThrow("connection_changed");
    expect((await store.getConnectionByArtist("artist-a"))?.status).toBe("DISCONNECTED");
    expect((await original(conn.id)).every((m) => m.status === "DISCONNECTED")).toBe(true);
  });
});

describe("deletion", () => {
  it("handles callbacks identified by the Facebook app-scoped user", async () => {
    const store = new MemoryInstagramStore();
    const conn = await connectFromOAuthCode(store, { artistProfileId: "artist-a", code: "mock_a" });
    await store.upsertConnection({ ...conn, metaUserId: "fb-user" });
    await runManualSync(store, "artist-a");
    const permalink = (await store.listMedia(conn.id))[0].permalink;
    const ledger = new MemoryDeletionLedger();

    const result = await handleDataDeletion(store, signed("fb-user"), new Date(), ledger);
    expect(result.ok).toBe(true);
    expect(await store.getConnectionByArtist("artist-a")).toBeNull();
    expect(await ledger.isHeld(conn.igUserId)).toBe(true);
    expect(await ledger.deletedPermalinksAmong([permalink])).toEqual(new Set([permalink]));
  });

  it("disconnects on a mapped deauthorization callback", async () => {
    const store = new MemoryInstagramStore();
    const conn = await connectFromOAuthCode(store, { artistProfileId: "artist-a", code: "mock_a" });
    await store.upsertConnection({ ...conn, metaUserId: "fb-user" });
    await handleDeauthorize(store, signed("fb-user"));
    expect((await store.getConnectionByArtist("artist-a"))?.status).toBe("DISCONNECTED");
  });

  it("hides content and blocks reconnecting while deletion is pending", async () => {
    const store = new MemoryInstagramStore();
    const conn = await connectFromOAuthCode(store, { artistProfileId: "artist-a", code: "mock_a" });
    await runManualSync(store, "artist-a");
    const ledger = new MemoryDeletionLedger();
    ledger.recordCompleted = async () => {
      throw new Error("unavailable");
    };
    await handleDataDeletion(store, signed(conn.igUserId), new Date(), ledger);
    expect((await store.getConnectionByArtist("artist-a"))?.status).toBe("DISCONNECTED");
    await expect(
      connectFromOAuthCode(store, { artistProfileId: "artist-a", code: "mock_a" }),
    ).rejects.toThrow("deletion_hold");

    const recovered = new MemoryDeletionLedger();
    const retry = await handleDataDeletion(store, signed(conn.igUserId), new Date(), recovered);
    expect(retry.ok).toBe(true);
    expect(await store.getConnectionByArtist("artist-a")).toBeNull();
    expect(await recovered.isHeld(conn.igUserId)).toBe(true);
  });

  it("fails closed on deployed environments without an independent ledger", async () => {
    const ledger = getDeletionLedger({ VERCEL_ENV: "production" } as unknown as NodeJS.ProcessEnv);
    await expect(ledger.isHeld("ig")).rejects.toThrow("deletion_ledger_required");
    expect(() =>
      getDeletionLedger({
        VERCEL_ENV: "preview",
        DATABASE_URL: "postgresql://u:p@ep-preview.neon.tech/v8_preview",
        INSTAGRAM_DELETION_LEDGER_URL: "postgresql://u:p@ep-delicate-heart-bio6k475.neon.tech/review",
      } as unknown as NodeJS.ProcessEnv),
    ).toThrow("deletion_ledger_preview_isolation");
  });
});

describe("release gate", () => {
  const artist = { id: "profile-a", artistId: "artist-a" };
  it("keeps general production connections closed before Meta approval", () => {
    expect(instagramConnectionAllowed(artist, { VERCEL_ENV: "production" })).toBe(false);
    expect(
      instagramConnectionAllowed(artist, { VERCEL_ENV: "production", INSTAGRAM_CONNECTION_ENABLED: "on" }),
    ).toBe(false);
    expect(
      instagramConnectionAllowed(artist, {
        VERCEL_ENV: "production",
        INSTAGRAM_CONNECTION_ENABLED: "on",
        META_USE_CASE_APPROVED: "yes",
      }),
    ).toBe(true);
    expect(
      instagramConnectionAllowed(artist, { VERCEL_ENV: "preview", INSTAGRAM_PRELAUNCH_ARTIST_IDS: "artist-a" }),
    ).toBe(true);
  });
});
