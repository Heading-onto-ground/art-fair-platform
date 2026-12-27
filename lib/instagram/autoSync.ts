import type { AccountSyncLock } from "./syncLock";
import { getProcessSyncLock } from "./syncLock";
import type { StoredConnection } from "./store/types";

/** Earlier six-hour candidate. The batch uses the one-hour target and is still not scheduled. */
export const AUTO_SYNC_INTERVAL_CANDIDATE_MS = 6 * 60 * 60 * 1000;

/** One hour after Meta limits and hosting cost are accepted. vercel.json does not call it. */
export const AUTO_SYNC_TARGET_INTERVAL_MS = 60 * 60 * 1000;

/** Newest page only. Older history is a separate import, not every run. */
export const AUTO_SYNC_PAGE = { maxPages: 1, maxMedia: 25 } as const;

/**
 * One media page. A failed read reports an invalid token or a rate limit itself,
 * so the sync does not spend a second call on debug_token.
 */
export const ESTIMATED_CALLS_PER_AUTO_RUN = 1;

export function autoSyncEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.INSTAGRAM_AUTO_SYNC === "on";
}

export function retryCount(lastSyncError: string | null): number {
  const match = /^retry:(\d+)\b/.exec(lastSyncError ?? "");
  return match ? Number(match[1]) : 0;
}

export function backoffDelayMs(failures: number, baseMs: number): number {
  const steps = Math.min(Math.max(failures, 0), 5);
  return baseMs * 2 ** steps;
}

export function classifySyncError(message: string): "token_invalid" | "rate_limited" | "transient" {
  if (message === "token_invalid" || message === "token_expired" || message === "token_missing") return "token_invalid";
  if (/rate|limit|429|request limit/i.test(message)) return "rate_limited";
  return "transient";
}

/** A capped page must not be treated as proof that older posts were deleted. */
export function pageMayHaveGap(fetched: number, fetchComplete: boolean, maxMedia = AUTO_SYNC_PAGE.maxMedia): boolean {
  return !fetchComplete && fetched >= maxMedia;
}

export function nextSyncAt(
  conn: StoredConnection,
  now: Date,
  intervalMs = AUTO_SYNC_TARGET_INTERVAL_MS,
): Date | null {
  if (conn.status !== "ACTIVE" || !conn.tokenCipher || conn.disconnectedAt) return null;
  if (!conn.lastSyncAt) return now;
  const failures = retryCount(conn.lastSyncError);
  const wait = failures > 0 ? backoffDelayMs(failures, intervalMs) : intervalMs;
  return new Date(conn.lastSyncAt.getTime() + wait);
}

export function isAutoSyncCandidate(
  conn: StoredConnection,
  now: Date,
  intervalMs = AUTO_SYNC_TARGET_INTERVAL_MS,
): boolean {
  if (conn.status !== "ACTIVE" || !conn.tokenCipher || conn.disconnectedAt) return false;
  if (!conn.lastSyncAt) return true;
  const failures = retryCount(conn.lastSyncError);
  const wait = failures > 0 ? backoffDelayMs(failures, intervalMs) : intervalMs;
  return now.getTime() - conn.lastSyncAt.getTime() >= wait;
}

export function estimateDailyCalls(artists: number, runsPerDay: number, callsPerRun = ESTIMATED_CALLS_PER_AUTO_RUN): number {
  return artists * runsPerDay * callsPerRun;
}

export type AutoSyncOutcome =
  | "disabled"
  | "not_due"
  | "concurrent_skip"
  | "synced"
  | "token_invalid"
  | "rate_limited"
  | "transient"
  | "budget"
  | "deletion_hold";

export async function runAutomaticSyncBatch(input: {
  connections: StoredConnection[];
  now: Date;
  enabled: boolean;
  intervalMs?: number;
  /** Database lock on the scheduled path. Defaults to this process only. */
  lock?: AccountSyncLock;
  sync: (artistProfileId: string) => Promise<{ imported: number; fetchComplete: boolean }>;
  markConnection: (row: StoredConnection) => Promise<void>;
}): Promise<{ enabled: boolean; considered: number; ran: number; results: Array<{ artistProfileId: string; outcome: AutoSyncOutcome }> }> {
  if (!input.enabled) {
    return { enabled: false, considered: 0, ran: 0, results: [] };
  }
  const intervalMs = input.intervalMs ?? AUTO_SYNC_TARGET_INTERVAL_MS;
  const lock = input.lock ?? getProcessSyncLock();
  const results: Array<{ artistProfileId: string; outcome: AutoSyncOutcome }> = [];
  let ran = 0;
  for (const conn of input.connections) {
    if (!isAutoSyncCandidate(conn, input.now, intervalMs)) {
      results.push({ artistProfileId: conn.artistProfileId, outcome: "not_due" });
      continue;
    }
    const handle = await lock.tryAcquire(conn.id, input.now);
    if (!handle) {
      results.push({ artistProfileId: conn.artistProfileId, outcome: "concurrent_skip" });
      continue;
    }
    try {
      await input.sync(conn.artistProfileId);
      ran += 1;
      results.push({ artistProfileId: conn.artistProfileId, outcome: "synced" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "transient";
      if (message === "deletion_hold") {
        results.push({ artistProfileId: conn.artistProfileId, outcome: "deletion_hold" });
        continue;
      }
      if (message === "api_budget_exceeded") {
        results.push({ artistProfileId: conn.artistProfileId, outcome: "budget" });
        continue;
      }
      if (message === "sync_in_progress") {
        results.push({ artistProfileId: conn.artistProfileId, outcome: "concurrent_skip" });
        continue;
      }
      const kind = classifySyncError(message);
      if (kind === "token_invalid") {
        await input.markConnection({
          ...conn,
          status: "TOKEN_EXPIRED",
          lastSyncError: "token_invalid",
          lastSyncAt: input.now,
        });
        results.push({ artistProfileId: conn.artistProfileId, outcome: "token_invalid" });
      } else {
        const nextRetry = retryCount(conn.lastSyncError) + 1;
        await input.markConnection({
          ...conn,
          lastSyncError: `retry:${nextRetry} ${kind}`,
          lastSyncAt: input.now,
        });
        results.push({ artistProfileId: conn.artistProfileId, outcome: kind });
      }
    } finally {
      await lock.release(conn.id, handle.owner);
    }
  }
  return { enabled: true, considered: input.connections.length, ran, results };
}
