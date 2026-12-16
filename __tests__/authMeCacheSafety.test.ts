import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("auth/me cache session isolation", () => {
  beforeEach(() => {
    vi.resetModules();
    const store = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => {
        store.delete(k);
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("clearMeCache prevents serving a previous user session after logout/login", async () => {
    let userId = "user-a";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ session: { userId, role: "artist" }, profile: { name: userId } }),
      }))
    );

    const { fetchMe, clearMeCache } = await import("@/lib/authClient");
    const first = await fetchMe({ force: true });
    expect(first?.session?.userId).toBe("user-a");

    // Simulate logout then another account logging in on the same browser profile.
    clearMeCache();
    userId = "user-b";
    const second = await fetchMe({ force: true });
    expect(second?.session?.userId).toBe("user-b");
    expect(second?.session?.userId).not.toBe("user-a");
  });

  it("does not treat 503 temporary_unavailable as a cached logged-out state", async () => {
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
