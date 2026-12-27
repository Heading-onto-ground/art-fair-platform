import crypto from "crypto";

/** A crashed server stops holding the row after this. Not a schedule. */
export const SYNC_LOCK_TTL_MS = 10 * 60 * 1000;

export type SyncLockHandle = { owner: string };

/**
 * One lock per Instagram connection, shared by manual and automatic sync.
 * The scheduled path must use the database implementation. This memory
 * implementation is the same expiry rule, for tests and a single process.
 */
export type AccountSyncLock = {
  tryAcquire(connectionId: string, now: Date, ttlMs?: number): Promise<SyncLockHandle | null>;
  release(connectionId: string, owner: string): Promise<void>;
};

type Held = { owner: string; until: number };

export function createMemorySyncLock(): AccountSyncLock & { reset(): void } {
  const held = new Map<string, Held>();
  return {
    async tryAcquire(connectionId, now, ttlMs = SYNC_LOCK_TTL_MS) {
      const current = held.get(connectionId);
      if (current && current.until > now.getTime()) return null;
      const owner = crypto.randomUUID();
      held.set(connectionId, { owner, until: now.getTime() + ttlMs });
      return { owner };
    },
    async release(connectionId, owner) {
      const current = held.get(connectionId);
      if (current?.owner === owner) held.delete(connectionId);
    },
    reset() {
      held.clear();
    },
  };
}

const processLock = createMemorySyncLock();

export function getProcessSyncLock(): AccountSyncLock {
  return processLock;
}

export function resetAutoSyncLocks(): void {
  processLock.reset();
}

/** SQL store uses a row lock. Every other store shares this process. */
export function getAccountSyncLock(): AccountSyncLock {
  if (process.env.INSTAGRAM_STORE === "sql") {
    // Loaded only for the SQL store so unit tests do not open Prisma.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getSqlAccountSyncLock } = require("./store/sql") as typeof import("./store/sql");
    return getSqlAccountSyncLock();
  }
  return processLock;
}

/**
 * Database lock. The caller passes the row update so tests can use memory
 * and the SQL store can pass Prisma without this module opening a connection.
 * A takeover is allowed only when the previous lock is missing or already due.
 */
export function createRowSyncLock(
  update: (sql: "acquire" | "release", params: { owner: string; until: Date; now: Date; connectionId: string }) => Promise<number>,
): AccountSyncLock {
  return {
    async tryAcquire(connectionId, now, ttlMs = SYNC_LOCK_TTL_MS) {
      const owner = crypto.randomUUID();
      const until = new Date(now.getTime() + ttlMs);
      const updated = await update("acquire", { owner, until, now, connectionId });
      return updated === 1 ? { owner } : null;
    },
    async release(connectionId, owner) {
      await update("release", { owner, until: new Date(0), now: new Date(0), connectionId });
    },
  };
}
