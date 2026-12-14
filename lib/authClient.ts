export type Role = "artist" | "gallery" | "curator";

export type MeResponse = {
  session: { userId: string; role: Role; email?: string } | null;
  profile: Record<string, unknown> | null;
  error?: string;
  category?: string;
};

const ME_CACHE_KEY = "afp_me_cache_v1";
const ME_CACHE_TTL_MS = 20_000;
const LEGACY_CACHE_KEYS = ["afp_topbar_me_v1"];

let inflight: Promise<MeResponse | null> | null = null;

function readCachedMe() {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(ME_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { ts: number; data: MeResponse | null };
    if (!parsed?.ts) return null;
    if (Date.now() - parsed.ts > ME_CACHE_TTL_MS) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function writeCachedMe(data: MeResponse | null) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(ME_CACHE_KEY, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    // ignore cache write failure
  }
}

/** Clear client auth cache after login/logout or explicit invalidation. */
export function clearMeCache() {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(ME_CACHE_KEY);
    for (const key of LEGACY_CACHE_KEYS) sessionStorage.removeItem(key);
  } catch {
    // ignore
  }
}

/**
 * Shared /api/auth/me fetcher with short TTL cache + in-flight coalescing.
 * Concurrent callers share one network request (reduces DB load under TopBar + nav).
 */
export async function fetchMe(options?: {
  preferCache?: boolean;
  force?: boolean;
}): Promise<MeResponse | null> {
  const preferCache = options?.preferCache !== false;
  const force = options?.force === true;

  if (!force && preferCache) {
    const cached = readCachedMe();
    if (cached) return cached;
  }

  if (!force && inflight) return inflight;

  const holder: { promise: Promise<MeResponse | null> | null } = { promise: null };
  holder.promise = (async () => {
    try {
      const res = await fetch("/api/auth/me?lite=1", {
        cache: "no-store",
        credentials: "include",
      });
      const data = (await res.json().catch(() => null)) as MeResponse | null;
      // Do not cache transient outages as "logged out".
      if (res.status === 503 || data?.error === "temporary_unavailable") {
        return data ?? { session: null, profile: null, error: "temporary_unavailable" };
      }
      if (res.ok) writeCachedMe(data);
      return data;
    } catch {
      return null;
    } finally {
      if (inflight === holder.promise) inflight = null;
    }
  })();

  if (!force) inflight = holder.promise;
  return holder.promise;
}
