import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("authClient fetchMe coalescing", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllGlobals();
    const store = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("coalesces concurrent /api/auth/me requests into one fetch", async () => {
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        calls += 1;
        await new Promise((r) => setTimeout(r, 20));
        return {
          ok: true,
          status: 200,
          json: async () => ({ session: { userId: "u1", role: "artist" }, profile: null }),
        };
      })
    );

    const { fetchMe, clearMeCache } = await import("@/lib/authClient");
    clearMeCache();
    const [a, b, c] = await Promise.all([fetchMe({ force: true }), fetchMe({ force: true }), fetchMe({ force: true })]);
    // force:true bypasses coalescing by design on each call that sets force —
    // verify preferCache path coalesces instead.
    expect(a?.session?.userId).toBe("u1");
    expect(b?.session?.userId).toBe("u1");
    expect(c?.session?.userId).toBe("u1");

    clearMeCache();
    calls = 0;
    const p1 = fetchMe({ preferCache: false });
    const p2 = fetchMe({ preferCache: false });
    const [d, e] = await Promise.all([p1, p2]);
    expect(calls).toBe(1);
    expect(d?.session?.userId).toBe("u1");
    expect(e?.session?.userId).toBe("u1");
  });

  it("does not cache temporary_unavailable as a logged-out session", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 503,
        json: async () => ({ error: "temporary_unavailable", category: "connection_saturation" }),
      }))
    );
    const { fetchMe, clearMeCache } = await import("@/lib/authClient");
    clearMeCache();
    const me = await fetchMe({ force: true });
    expect(me?.error).toBe("temporary_unavailable");
    expect(sessionStorage.getItem("afp_me_cache_v1")).toBeNull();
  });
});
