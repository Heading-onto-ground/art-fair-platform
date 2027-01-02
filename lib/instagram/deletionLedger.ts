import crypto from "crypto";
import type { InstagramStore } from "./store/types";

export type DeletionLedger = {
  recordCompleted(input: { igUserId: string; confirmationCode: string; at: Date }): Promise<void>;
  isHeld(igUserId: string): Promise<boolean>;
  heldAmong?(igUserIds: readonly string[]): Promise<Set<string>>;
  recordDeletedPermalinks?(permalinks: readonly string[], confirmationCode: string, at: Date): Promise<void>;
  deletedPermalinksAmong?(permalinks: readonly string[]): Promise<Set<string>>;
};

/** Instagram shortcode identifies the same post across /p/, /reel/ and /tv/ URLs. */
export function instagramPostKey(permalink: string): string {
  try {
    const url = new URL(permalink);
    const match = url.pathname.match(/^\/(?:p|reel|tv)\/([A-Za-z0-9_-]+)\/?$/);
    if (match) return match[1];
  } catch {
    // Keep an opaque key for malformed stored values.
  }
  return permalink;
}

function permalinkKey(permalink: string): string {
  return `permalink:${instagramPostKey(permalink)}`;
}

export type DeletionQuery = (sql: string, params: unknown[]) => Promise<{ rows: unknown[] }>;

const HOLD_TABLE = `"InstagramDeletionHold"`;

export function deletionFingerprint(igUserId: string): string {
  return crypto.createHash("sha256").update(`rob-ig-deletion:${igUserId}`).digest("hex");
}

export function neonEndpointKey(hostname: string): string {
  return hostname.toLowerCase().replace("-pooler", "");
}

/** A ledger on the same Neon endpoint is rewound with every database on that branch. */
export function assertIndependentLedgerUrl(ledgerUrl: string, databaseUrl: string): void {
  let ledger: URL;
  let database: URL;
  try {
    ledger = new URL(ledgerUrl);
    database = new URL(databaseUrl);
  } catch {
    throw new Error("deletion_ledger_url_invalid");
  }
  if (!ledger.hostname || !database.hostname) throw new Error("deletion_ledger_url_invalid");
  if (!/^postgres(ql)?:$/.test(ledger.protocol) || !/^postgres(ql)?:$/.test(database.protocol)) {
    throw new Error("deletion_ledger_url_invalid");
  }
  if (neonEndpointKey(ledger.hostname) === neonEndpointKey(database.hostname)) {
    throw new Error("deletion_ledger_same_branch");
  }
}

export class MemoryDeletionLedger implements DeletionLedger {
  private held = new Map<string, { confirmationCode: string; at: string }>();

  async recordCompleted(input: { igUserId: string; confirmationCode: string; at: Date }): Promise<void> {
    this.held.set(deletionFingerprint(input.igUserId), {
      confirmationCode: input.confirmationCode,
      at: input.at.toISOString(),
    });
  }

  async isHeld(igUserId: string): Promise<boolean> {
    return this.held.has(deletionFingerprint(igUserId));
  }

  async recordDeletedPermalinks(permalinks: readonly string[], confirmationCode: string, at: Date): Promise<void> {
    for (const permalink of permalinks) {
      await this.recordCompleted({ igUserId: permalinkKey(permalink), confirmationCode, at });
    }
  }

  async deletedPermalinksAmong(permalinks: readonly string[]): Promise<Set<string>> {
    return new Set(permalinks.filter((p) => this.held.has(deletionFingerprint(permalinkKey(p)))));
  }
}

const noopLedger: DeletionLedger = {
  async recordCompleted() {},
  async isHeld() {
    return false;
  },
};

async function ensureHoldTable(query: DeletionQuery): Promise<void> {
  await query(
    `CREATE TABLE IF NOT EXISTS ${HOLD_TABLE} (
      fingerprint text PRIMARY KEY,
      "confirmationCode" text NOT NULL,
      "completedAt" timestamptz NOT NULL
    )`,
    [],
  );
}

const unavailableLedger: DeletionLedger = {
  async recordCompleted() {
    throw new Error("deletion_ledger_required");
  },
  async isHeld() {
    throw new Error("deletion_ledger_required");
  },
  async recordDeletedPermalinks() {
    throw new Error("deletion_ledger_required");
  },
  async deletedPermalinksAmong() {
    throw new Error("deletion_ledger_required");
  },
};

export function createQueryDeletionLedger(query: DeletionQuery, state: { ready?: Promise<void> } = {}): DeletionLedger {
  const ensure = async () => {
    if (!state.ready) {
      state.ready = ensureHoldTable(query).catch((error) => {
        state.ready = undefined;
        throw error;
      });
    }
    await state.ready;
  };
  return {
    async recordCompleted(input) {
      await ensure();
      await query(
        `INSERT INTO ${HOLD_TABLE} (fingerprint, "confirmationCode", "completedAt")
         VALUES ($1, $2, $3)
         ON CONFLICT (fingerprint) DO NOTHING`,
        [deletionFingerprint(input.igUserId), input.confirmationCode, input.at],
      );
    },
    async isHeld(igUserId) {
      await ensure();
      const found = await query(`SELECT 1 FROM ${HOLD_TABLE} WHERE fingerprint = $1 LIMIT 1`, [
        deletionFingerprint(igUserId),
      ]);
      return found.rows.length > 0;
    },
    async heldAmong(igUserIds) {
      const unique = Array.from(new Set(igUserIds));
      if (unique.length === 0) return new Set<string>();
      await ensure();
      const fingerprints = unique.map(deletionFingerprint);
      const found = await query(`SELECT fingerprint FROM ${HOLD_TABLE} WHERE fingerprint = ANY($1::text[])`, [
        fingerprints,
      ]);
      const held = new Set((found.rows as Array<{ fingerprint: string }>).map((r) => r.fingerprint));
      return new Set(unique.filter((id) => held.has(deletionFingerprint(id))));
    },
    async recordDeletedPermalinks(permalinks, confirmationCode, at) {
      if (permalinks.length === 0) return;
      await ensure();
      const fingerprints = Array.from(new Set(permalinks.map((p) => deletionFingerprint(permalinkKey(p)))));
      await query(
        `INSERT INTO ${HOLD_TABLE} (fingerprint, "confirmationCode", "completedAt")
         SELECT value, $2, $3 FROM unnest($1::text[]) AS value
         ON CONFLICT (fingerprint) DO NOTHING`,
        [fingerprints, confirmationCode, at],
      );
    },
    async deletedPermalinksAmong(permalinks) {
      if (permalinks.length === 0) return new Set<string>();
      await ensure();
      const fingerprints = permalinks.map((p) => deletionFingerprint(permalinkKey(p)));
      const found = await query(`SELECT fingerprint FROM ${HOLD_TABLE} WHERE fingerprint = ANY($1::text[])`, [
        fingerprints,
      ]);
      const held = new Set((found.rows as Array<{ fingerprint: string }>).map((r) => r.fingerprint));
      return new Set(permalinks.filter((p) => held.has(deletionFingerprint(permalinkKey(p)))));
    },
  };
}

type LedgerPool = {
  query(sql: string, params: unknown[]): Promise<{ rows: unknown[] }>;
  on(event: "error", listener: (error: Error) => void): unknown;
};

const ledgerGlobal = globalThis as typeof globalThis & {
  robInstagramLedgerStates?: Map<string, { ready?: Promise<void> }>;
  robInstagramLedgerPools?: Map<string, LedgerPool>;
};
const ledgerStates = ledgerGlobal.robInstagramLedgerStates ??= new Map<string, { ready?: Promise<void> }>();
const ledgerPools = ledgerGlobal.robInstagramLedgerPools ??= new Map<string, LedgerPool>();

export function getDeletionLedger(env: NodeJS.ProcessEnv = process.env): DeletionLedger {
  const ledgerUrl = String(env.INSTAGRAM_DELETION_LEDGER_URL || "").trim();
  if (!ledgerUrl) {
    const required =
      env.VERCEL_ENV === "production" ||
      env.VERCEL_ENV === "preview" ||
      env.INSTAGRAM_REQUIRE_DELETION_LEDGER === "1";
    return required ? unavailableLedger : noopLedger;
  }
  const databaseUrl = String(env.DATABASE_URL || "").trim();
  if (!databaseUrl) throw new Error("deletion_ledger_database_missing");
  assertIndependentLedgerUrl(ledgerUrl, databaseUrl);
  const ledgerHost = new URL(ledgerUrl).hostname.toLowerCase();
  if (env.VERCEL_ENV === "preview") {
    if (
      !ledgerHost.endsWith(".neon.tech") ||
      ledgerHost.includes("vvdx") ||
      ledgerHost.includes("ep-delicate-heart-bio6k475")
    ) {
      throw new Error("deletion_ledger_preview_isolation");
    }
  }
  const key = crypto.createHash("sha256").update(ledgerUrl).digest("hex");
  let state = ledgerStates.get(key);
  if (!state) {
    state = {};
    ledgerStates.set(key, state);
  }
  return createQueryDeletionLedger(async (sql, params) => {
    let pool = ledgerPools.get(key);
    if (!pool) {
      const { Pool } = await import("pg");
      pool = ledgerPools.get(key);
      if (!pool) {
        const local = ledgerHost === "localhost" || ledgerHost === "127.0.0.1" || ledgerHost === "[::1]";
        pool = new Pool({
          connectionString: ledgerUrl,
          ssl: local ? false : { rejectUnauthorized: false },
          max: 2,
          idleTimeoutMillis: 10_000,
          connectionTimeoutMillis: 15_000,
          allowExitOnIdle: true,
        }) as LedgerPool;
        pool.on("error", () => {
          console.error("Instagram deletion ledger connection unavailable.");
        });
        ledgerPools.set(key, pool);
      }
    }
    return pool.query(sql, params);
  }, state);
}

export async function reapplyDeletionHolds(store: InstagramStore, ledger: DeletionLedger): Promise<number> {
  let removed = 0;
  for (const conn of await store.listConnections()) {
    if (!(await ledger.isHeld(conn.igUserId))) continue;
    const result = await store.eraseMetaPlatformData(conn.igUserId);
    if (result === "erased") removed += 1;
  }
  return removed;
}
