/**
 * Optional PostgreSQL-backed store (requires add-instagram-sync.sql applied).
 * Uses raw SQL so the shared Prisma client does not need regeneration.
 */
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { parseStoredUtcTimestamp } from "@/lib/pgTimestamp";
import { startOfUtcDay, type ApiUsageLedger } from "../apiBudget";
import { createRowSyncLock, type AccountSyncLock } from "../syncLock";
import type { DeletionRequestRow, InstagramStore, StoredConnection, StoredMedia } from "./types";
import type { ConnectionStatus, MediaStatus, ModerationState, PromotionKind, PublishReason, SyncMode, IgMediaType } from "../types";

function storedDate(value: unknown): Date {
  if (value instanceof Date) return new Date(value.getTime());
  return parseStoredUtcTimestamp(String(value));
}

function rowConn(r: Record<string, unknown>): StoredConnection {
  return {
    id: String(r.id),
    artistProfileId: String(r.artistProfileId),
    igUserId: String(r.igUserId),
    metaUserId: r.metaUserId ? String(r.metaUserId) : null,
    igUsername: String(r.igUsername),
    accountType: r.accountType === "Business" ? "Business" : "Media_Creator",
    status: String(r.status) as ConnectionStatus,
    syncMode: String(r.syncMode) as SyncMode,
    syncTags: Array.isArray(r.syncTags) ? (r.syncTags as string[]) : [],
    autoSyncSince: r.autoSyncSince ? storedDate(r.autoSyncSince) : null,
    tokenCipher: r.tokenCipher ? String(r.tokenCipher) : null,
    tokenIssuedAt: r.tokenIssuedAt ? storedDate(r.tokenIssuedAt) : null,
    tokenExpiresAt: r.tokenExpiresAt ? storedDate(r.tokenExpiresAt) : null,
    connectedAt: storedDate(r.connectedAt),
    lastSyncAt: r.lastSyncAt ? storedDate(r.lastSyncAt) : null,
    lastSyncError: r.lastSyncError ? String(r.lastSyncError) : null,
    disconnectedAt: r.disconnectedAt ? storedDate(r.disconnectedAt) : null,
  };
}

function rowMedia(r: Record<string, unknown>): StoredMedia {
  return {
    id: String(r.id),
    connectionId: String(r.connectionId),
    artistProfileId: String(r.artistProfileId),
    externalMediaId: String(r.externalMediaId),
    permalink: String(r.permalink),
    publishedAt: storedDate(r.publishedAt),
    mediaType: String(r.mediaType) as IgMediaType,
    caption: r.caption != null ? String(r.caption) : null,
    hashtags: Array.isArray(r.hashtags) ? (r.hashtags as string[]) : [],
    mediaUrlCache: r.mediaUrlCache ? String(r.mediaUrlCache) : null,
    mediaUrlFetchedAt: r.mediaUrlFetchedAt ? storedDate(r.mediaUrlFetchedAt) : null,
    childUrlCache: Array.isArray(r.childUrlCache) ? (r.childUrlCache as string[]) : [],
    status: String(r.status) as MediaStatus,
    moderation: String(r.moderation) as ModerationState,
    publishReason: r.publishReason ? (String(r.publishReason) as PublishReason) : null,
    consentedAt: r.consentedAt ? storedDate(r.consentedAt) : null,
    importedAt: storedDate(r.importedAt),
    lastSyncedAt: storedDate(r.lastSyncedAt),
    promotedArtworkId: r.promotedArtworkId ? String(r.promotedArtworkId) : null,
    promotionKind: r.promotionKind ? (String(r.promotionKind) as PromotionKind) : null,
  };
}

type SqlTx = {
  $queryRawUnsafe<T = unknown>(query: string, ...values: unknown[]): Promise<T>;
  $executeRawUnsafe(query: string, ...values: unknown[]): Promise<number>;
};

async function lockCurrentConnection(tx: SqlTx, expected: StoredConnection, requireActive = true): Promise<StoredConnection | null> {
  const rows = await tx.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT * FROM "InstagramConnection" WHERE id = $1 FOR UPDATE`,
    expected.id,
  );
  if (!rows[0]) return null;
  const current = rowConn(rows[0]);
  if (
    current.artistProfileId !== expected.artistProfileId ||
    current.igUserId !== expected.igUserId ||
    current.tokenCipher !== expected.tokenCipher ||
    current.status !== expected.status ||
    (requireActive && current.status !== "ACTIVE")
  ) return null;
  return current;
}

async function upsertMedia(tx: SqlTx, rows: StoredMedia[]): Promise<void> {
  // Keep the last value if a plan contains the same media id more than once.
  const unique = Array.from(new Map(rows.map((r) => [r.id, r])).values());
  for (let start = 0; start < unique.length; start += 100) {
    const batch = unique.slice(start, start + 100);
    const values: unknown[] = [];
    const tuples = batch.map((r) => {
      const fields: unknown[] = [
        r.id, r.connectionId, r.artistProfileId, r.externalMediaId, r.permalink,
        r.publishedAt, r.mediaType, r.caption, r.hashtags, r.mediaUrlCache,
        r.mediaUrlFetchedAt, r.childUrlCache, r.status, r.moderation, r.publishReason,
        r.consentedAt, r.importedAt, r.lastSyncedAt, r.promotedArtworkId, r.promotionKind,
      ];
      return "(" + fields.map((value, i) => {
        values.push(value);
        return "$" + values.length + (i === 8 || i === 11 ? "::text[]" : "");
      }).join(",") + ")";
    });
    await tx.$executeRawUnsafe(
      `INSERT INTO "InstagramMedia"(
        id,"connectionId","artistProfileId","externalMediaId",permalink,"publishedAt","mediaType",caption,hashtags,
        "mediaUrlCache","mediaUrlFetchedAt","childUrlCache",status,moderation,"publishReason","consentedAt",
        "importedAt","lastSyncedAt","promotedArtworkId","promotionKind"
      ) VALUES ${tuples.join(",")}
      ON CONFLICT (id) DO UPDATE SET
        permalink=EXCLUDED.permalink,"publishedAt"=EXCLUDED."publishedAt","mediaType"=EXCLUDED."mediaType",
        caption=EXCLUDED.caption,hashtags=EXCLUDED.hashtags,"mediaUrlCache"=EXCLUDED."mediaUrlCache",
        "mediaUrlFetchedAt"=EXCLUDED."mediaUrlFetchedAt","childUrlCache"=EXCLUDED."childUrlCache",
        status=EXCLUDED.status,moderation=EXCLUDED.moderation,"publishReason"=EXCLUDED."publishReason",
        "consentedAt"=EXCLUDED."consentedAt","lastSyncedAt"=EXCLUDED."lastSyncedAt",
        "promotedArtworkId"=EXCLUDED."promotedArtworkId","promotionKind"=EXCLUDED."promotionKind"
      WHERE "InstagramMedia"."connectionId"=EXCLUDED."connectionId"`,
      ...values,
    );
  }
}

class SqlInstagramStore implements InstagramStore {
  readonly kind = "sql" as const;

  async listConnections(): Promise<StoredConnection[]> {
    const rows = (await prisma.$queryRawUnsafe(
      `SELECT * FROM "InstagramConnection" ORDER BY "connectedAt" ASC`,
    )) as Record<string, unknown>[];
    return rows.map(rowConn);
  }

  async getConnectionByArtist(artistProfileId: string): Promise<StoredConnection | null> {
    const rows = (await prisma.$queryRawUnsafe(
      `SELECT * FROM "InstagramConnection" WHERE "artistProfileId" = $1 LIMIT 1`,
      artistProfileId,
    )) as Record<string, unknown>[];
    return rows[0] ? rowConn(rows[0]) : null;
  }

  async getConnectionByIgUser(igUserId: string): Promise<StoredConnection | null> {
    const rows = (await prisma.$queryRawUnsafe(
      `SELECT * FROM "InstagramConnection" WHERE "igUserId" = $1 LIMIT 1`,
      igUserId,
    )) as Record<string, unknown>[];
    return rows[0] ? rowConn(rows[0]) : null;
  }

  async upsertConnection(row: StoredConnection): Promise<void> {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "InstagramConnection"(
        id,"artistProfileId","igUserId","igUsername","accountType",status,"syncMode","syncTags","autoSyncSince",
        "tokenCipher","tokenIssuedAt","tokenExpiresAt","connectedAt","lastSyncAt","lastSyncError","disconnectedAt","metaUserId"
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::text[],$9,$10,$11,$12,$13,$14,$15,$16,$17)
      ON CONFLICT ("artistProfileId") DO UPDATE SET
        "igUserId"=$3,"igUsername"=$4,"accountType"=$5,status=$6,"syncMode"=$7,"syncTags"=$8::text[],"autoSyncSince"=$9,
        "tokenCipher"=$10,"tokenIssuedAt"=$11,"tokenExpiresAt"=$12,"lastSyncAt"=$14,"lastSyncError"=$15,"disconnectedAt"=$16,
        "metaUserId"=COALESCE($17, CASE WHEN "InstagramConnection"."igUserId"=$3 THEN "InstagramConnection"."metaUserId" ELSE NULL END)`,
      row.id,
      row.artistProfileId,
      row.igUserId,
      row.igUsername,
      row.accountType,
      row.status,
      row.syncMode,
      row.syncTags,
      row.autoSyncSince,
      row.tokenCipher,
      row.tokenIssuedAt,
      row.tokenExpiresAt,
      row.connectedAt,
      row.lastSyncAt,
      row.lastSyncError,
      row.disconnectedAt,
      row.metaUserId ?? null,
    );
  }

  async listMedia(connectionId: string): Promise<StoredMedia[]> {
    const rows = (await prisma.$queryRawUnsafe(
      `SELECT * FROM "InstagramMedia" WHERE "connectionId" = $1 ORDER BY "publishedAt" DESC, id DESC`,
      connectionId,
    )) as Record<string, unknown>[];
    return rows.map(rowMedia);
  }

  async replaceMediaForConnection(connectionId: string, rows: StoredMedia[]): Promise<void> {
    await prisma.$transaction(async (raw: unknown) => {
      const tx = raw as unknown as SqlTx;
      await tx.$queryRawUnsafe(`SELECT id FROM "InstagramConnection" WHERE id = $1 FOR UPDATE`, connectionId);
      const keep = rows.map((r) => r.id);
      await tx.$executeRawUnsafe(
        `DELETE FROM "InstagramMedia" WHERE "connectionId" = $1 AND NOT (id = ANY($2::text[]))`,
        connectionId,
        keep,
      );
      for (const r of rows) {
        if (r.connectionId !== connectionId) throw new Error("media_connection_mismatch");
      }
      await upsertMedia(tx, rows);
    }, { timeout: 30000 });
  }

  async commitSync(expected: StoredConnection, previous: StoredMedia[], next: StoredMedia[], updated: StoredConnection): Promise<void> {
    await prisma.$transaction(async (raw: unknown) => {
      const tx = raw as unknown as SqlTx;
      const current = await lockCurrentConnection(tx, expected);
      if (!current) throw new Error("connection_changed");
      const rows = await tx.$queryRawUnsafe<Record<string, unknown>[]>(
        `SELECT * FROM "InstagramMedia" WHERE "connectionId" = $1 FOR UPDATE`,
        expected.id,
      );
      const latest = new Map(rows.map(rowMedia).map((r) => [r.id, r]));
      const before = new Map(previous.map((r) => [r.id, r]));
      const writes: StoredMedia[] = [];
      for (const r of next) {
        if (r.connectionId !== expected.id || r.artistProfileId !== expected.artistProfileId) {
          throw new Error("media_connection_mismatch");
        }
        const old = before.get(r.id);
        const now = latest.get(r.id);
        if (old && !now) continue; // Deleted while the sync was running.
        let merged = r;
        if (old && now) {
          const changed =
            now.status !== old.status ||
            now.moderation !== old.moderation ||
            now.promotionKind !== old.promotionKind ||
            now.publishReason !== old.publishReason ||
            (now.consentedAt?.getTime() ?? null) !== (old.consentedAt?.getTime() ?? null);
          if (changed) {
            const purged = r.status === "SOURCE_REMOVED" || r.status === "DISCONNECTED";
            merged = {
              ...r,
              status: purged ? r.status : now.status,
              moderation: now.moderation,
              promotionKind: now.promotionKind,
              promotedArtworkId: now.promotedArtworkId,
              publishReason: purged ? null : now.publishReason,
              consentedAt: purged ? null : now.consentedAt,
            };
          }
        }
        writes.push(merged);
      }
      await upsertMedia(tx, writes);
      await tx.$executeRawUnsafe(
        `UPDATE "InstagramConnection" SET "lastSyncAt"=$2,"lastSyncError"=$3 WHERE id=$1`,
        expected.id,
        updated.lastSyncAt,
        updated.lastSyncError,
      );
    }, { timeout: 30000 });
  }

  async updateConnectionIfCurrent(expected: StoredConnection, patch: Partial<StoredConnection>): Promise<boolean> {
    return prisma.$transaction(async (raw: unknown) => {
      const tx = raw as unknown as SqlTx;
      const current = await lockCurrentConnection(tx, expected, false);
      if (!current) return false;
      const next = { ...current, ...patch };
      await tx.$executeRawUnsafe(
        `UPDATE "InstagramConnection" SET status=$2,"tokenCipher"=$3,"tokenIssuedAt"=$4,"tokenExpiresAt"=$5,
          "lastSyncAt"=$6,"lastSyncError"=$7,"syncMode"=$8,"syncTags"=$9::text[],"autoSyncSince"=$10
         WHERE id=$1`,
        expected.id,
        next.status,
        next.tokenCipher,
        next.tokenIssuedAt,
        next.tokenExpiresAt,
        next.lastSyncAt,
        next.lastSyncError,
        next.syncMode,
        next.syncTags,
        next.autoSyncSince,
      );
      return true;
    });
  }

  async findConnectionsByMetaSubject(subject: string): Promise<StoredConnection[]> {
    const rows = (await prisma.$queryRawUnsafe(
      `SELECT * FROM "InstagramConnection" WHERE "igUserId"=$1 OR "metaUserId"=$1`,
      subject,
    )) as Record<string, unknown>[];
    return rows.map(rowConn);
  }

  async disconnectConnection(artistProfileId: string, at: Date): Promise<void> {
    await prisma.$transaction(async (raw: unknown) => {
      const tx = raw as unknown as SqlTx;
      const rows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `SELECT id FROM "InstagramConnection" WHERE "artistProfileId"=$1 FOR UPDATE`,
        artistProfileId,
      );
      if (!rows[0]) return;
      const id = rows[0].id;
      await tx.$executeRawUnsafe(
        `UPDATE "InstagramConnection" SET status='DISCONNECTED',"tokenCipher"=NULL,"tokenIssuedAt"=NULL,
          "tokenExpiresAt"=NULL,"disconnectedAt"=$2,"lastSyncError"=NULL,
          "syncMode"='SELECTED_ONLY',"syncTags"='{}',"autoSyncSince"=NULL WHERE id=$1`,
        id,
        at,
      );
      await tx.$executeRawUnsafe(
        `UPDATE "InstagramMedia" SET caption=NULL,hashtags='{}',"mediaUrlCache"=NULL,"mediaUrlFetchedAt"=NULL,"childUrlCache"='{}',
          status=CASE WHEN status='SOURCE_REMOVED' THEN 'SOURCE_REMOVED' ELSE 'DISCONNECTED' END,
          "publishReason"=NULL,"consentedAt"=NULL,"lastSyncedAt"=$2,
          "promotionKind"=CASE WHEN "promotionKind"='INSTAGRAM_REFERENCE' THEN NULL ELSE "promotionKind" END
         WHERE "connectionId"=$1`,
        id,
        at,
      );
    });
  }

  async saveSelection(expected: StoredConnection, rows: StoredMedia[]): Promise<void> {
    await prisma.$transaction(async (raw: unknown) => {
      const tx = raw as unknown as SqlTx;
      const current = await lockCurrentConnection(tx, expected, false);
      if (!current) throw new Error("connection_changed");
      for (let start = 0; start < rows.length; start += 100) {
        const batch = rows.slice(start, start + 100);
        const payload = batch.map((r) => ({
          id: r.id,
          status: r.status,
          publishReason: r.publishReason,
          consentedAt: r.consentedAt ? r.consentedAt.toISOString().replace(/Z$/, "") : null,
          promotedArtworkId: r.promotedArtworkId,
          promotionKind: r.promotionKind,
        }));
        const count = await tx.$executeRawUnsafe(
          `UPDATE "InstagramMedia" AS m SET status=s.status,"publishReason"=s."publishReason",
             "consentedAt"=s."consentedAt"::timestamp,"promotedArtworkId"=s."promotedArtworkId",
             "promotionKind"=s."promotionKind"
           FROM jsonb_to_recordset($3::jsonb) AS s(
             id text,status text,"publishReason" text,"consentedAt" text,
             "promotedArtworkId" text,"promotionKind" text)
           WHERE m.id=s.id AND m."connectionId"=$1 AND m."artistProfileId"=$2
             AND m.status NOT IN ('SOURCE_REMOVED','DISCONNECTED')`,
          expected.id,
          expected.artistProfileId,
          JSON.stringify(payload),
        );
        if (Number(count) !== batch.length) throw new Error("media_not_available");
      }
    }, { timeout: 30000 });
  }

  async getMediaById(id: string): Promise<StoredMedia | null> {
    const rows = (await prisma.$queryRawUnsafe(`SELECT * FROM "InstagramMedia" WHERE id = $1 LIMIT 1`, id)) as Record<
      string,
      unknown
    >[];
    return rows[0] ? rowMedia(rows[0]) : null;
  }

  async updateMedia(row: StoredMedia): Promise<void> {
    await prisma.$executeRawUnsafe(
      `UPDATE "InstagramMedia" SET status=$2,moderation=$3,"publishReason"=$4,"consentedAt"=$5,
        caption=$6,hashtags=$7::text[],"mediaUrlCache"=$8,"mediaUrlFetchedAt"=$9,"childUrlCache"=$10::text[],
        "lastSyncedAt"=$11,"promotedArtworkId"=$12,"promotionKind"=$13
       WHERE id=$1`,
      row.id,
      row.status,
      row.moderation,
      row.publishReason,
      row.consentedAt,
      row.caption,
      row.hashtags,
      row.mediaUrlCache,
      row.mediaUrlFetchedAt,
      row.childUrlCache,
      row.lastSyncedAt,
      row.promotedArtworkId,
      row.promotionKind,
    );
  }

  async recordDeletionRequest(row: DeletionRequestRow): Promise<void> {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "InstagramDeletionRequest"(id,"confirmationCode","igUserId",status,"createdAt","completedAt")
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT ("confirmationCode") DO NOTHING`,
      row.id,
      row.confirmationCode,
      row.igUserId,
      row.status,
      row.createdAt,
      row.completedAt,
    );
  }

  async getDeletionByIgUser(igUserId: string): Promise<DeletionRequestRow | null> {
    const rows = (await prisma.$queryRawUnsafe(
      `SELECT * FROM "InstagramDeletionRequest" WHERE "igUserId" = $1 ORDER BY "createdAt" DESC LIMIT 1`,
      igUserId,
    )) as Record<string, unknown>[];
    if (!rows[0]) return null;
    const r = rows[0];
    return {
      id: String(r.id),
      confirmationCode: String(r.confirmationCode),
      igUserId: r.igUserId == null ? null : String(r.igUserId),
      status: String(r.status) as "RECEIVED" | "COMPLETED",
      createdAt: storedDate(r.createdAt),
      completedAt: r.completedAt ? storedDate(r.completedAt) : null,
    };
  }

  async getDeletionByCode(code: string): Promise<DeletionRequestRow | null> {
    const rows = (await prisma.$queryRawUnsafe(
      `SELECT * FROM "InstagramDeletionRequest" WHERE "confirmationCode" = $1 LIMIT 1`,
      code,
    )) as Record<string, unknown>[];
    if (!rows[0]) return null;
    const r = rows[0];
    return {
      id: String(r.id),
      confirmationCode: String(r.confirmationCode),
      igUserId: r.igUserId == null ? null : String(r.igUserId),
      status: String(r.status) as "RECEIVED" | "COMPLETED",
      createdAt: storedDate(r.createdAt),
      completedAt: r.completedAt ? storedDate(r.completedAt) : null,
    };
  }

  async completeDeletion(code: string, at: Date): Promise<void> {
    await prisma.$executeRawUnsafe(
      `UPDATE "InstagramDeletionRequest" SET status='COMPLETED',"completedAt"=$2,"igUserId"=NULL WHERE "confirmationCode"=$1`,
      code,
      at,
    );
  }

  async eraseMetaPlatformData(igUserId: string): Promise<"erased" | "none"> {
    return prisma.$transaction(async (raw: unknown) => {
      const tx = raw as unknown as SqlTx;
      const rows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `SELECT id FROM "InstagramConnection" WHERE "igUserId"=$1 FOR UPDATE`,
        igUserId,
      );
      if (!rows[0]) return "none";
      const id = rows[0].id;
      // Keep anonymous counters so deleting an account cannot reset the daily API cap.
      await tx.$executeRawUnsafe(
        `UPDATE "InstagramApiUsage" SET "connectionId"='deleted' WHERE "connectionId"=$1`,
        id,
      );
      const reports = await tx.$queryRawUnsafe<Array<{ name: string | null }>>(
        `SELECT to_regclass('public."DiscoverReport"')::text AS name`,
      );
      if (reports[0]?.name) {
        await tx.$executeRawUnsafe(
          `DELETE FROM "DiscoverReport" WHERE "instagramMediaId" IN
             (SELECT id FROM "InstagramMedia" WHERE "connectionId"=$1)`,
          id,
        );
      }
      await tx.$executeRawUnsafe(`DELETE FROM "InstagramMedia" WHERE "connectionId"=$1`, id);
      await tx.$executeRawUnsafe(`DELETE FROM "InstagramConnection" WHERE id=$1`, id);
      return "erased";
    });
  }

  async purgeConnectionContent(connectionId: string, at: Date): Promise<void> {
    await prisma.$executeRawUnsafe(
      `UPDATE "InstagramMedia" SET caption=NULL,hashtags='{}',"mediaUrlCache"=NULL,"mediaUrlFetchedAt"=NULL,"childUrlCache"='{}',
        status=CASE WHEN status='SOURCE_REMOVED' THEN 'SOURCE_REMOVED' ELSE 'DISCONNECTED' END,
        "publishReason"=NULL,"consentedAt"=NULL,"lastSyncedAt"=$2
       WHERE "connectionId"=$1`,
      connectionId,
      at,
    );
  }
}

let singleton: SqlInstagramStore | null = null;

export function getSqlInstagramStore(): InstagramStore {
  if (!singleton) singleton = new SqlInstagramStore();
  return singleton;
}

let sqlLock: AccountSyncLock | null = null;

/** Row lock shared by every server that can see this database. */
export function getSqlAccountSyncLock(): AccountSyncLock {
  if (!sqlLock) {
    sqlLock = createRowSyncLock(async (kind, params) => {
      if (kind === "acquire") {
        const updated = await prisma.$executeRawUnsafe(
          `UPDATE "InstagramConnection"
           SET "syncLockToken" = $1, "syncLockUntil" = $2
           WHERE id = $3 AND ("syncLockUntil" IS NULL OR "syncLockUntil" <= $4)`,
          params.owner,
          params.until,
          params.connectionId,
          params.now,
        );
        return Number(updated);
      }
      const released = await prisma.$executeRawUnsafe(
        `UPDATE "InstagramConnection"
         SET "syncLockToken" = NULL, "syncLockUntil" = NULL
         WHERE id = $1 AND "syncLockToken" = $2`,
        params.connectionId,
        params.owner,
      );
      return Number(released);
    });
  }
  return sqlLock;
}

async function ensureDailyCounter(day: string, start: Date): Promise<void> {
  await prisma.$executeRawUnsafe(
    `INSERT INTO "InstagramApiDailyCounter"(day,calls)
     SELECT $1, COALESCE(SUM(calls),0)::int FROM "InstagramApiUsage" WHERE "createdAt" >= $2
     ON CONFLICT (day) DO NOTHING`,
    day,
    start,
  );
}

let sqlLedger: ApiUsageLedger | null = null;

export function getSqlUsageLedger(): ApiUsageLedger {
  if (!sqlLedger) {
    sqlLedger = {
      async record(entry) {
        const start = startOfUtcDay(entry.createdAt);
        const day = start.toISOString().slice(0, 10);
        await ensureDailyCounter(day, start);
        await prisma.$executeRawUnsafe(
          `WITH counted AS (
             UPDATE "InstagramApiDailyCounter" SET calls=calls+$4 WHERE day=$6 RETURNING calls
           )
           INSERT INTO "InstagramApiUsage"(id,"connectionId",source,calls,"createdAt")
           SELECT $1,$2,$3,$4,$5 FROM counted`,
          entry.id ?? crypto.randomUUID(),
          entry.connectionId,
          entry.source,
          entry.calls,
          entry.createdAt,
          day,
        );
      },
      async reserve(entry, cap) {
        const start = startOfUtcDay(entry.createdAt);
        const day = start.toISOString().slice(0, 10);
        await ensureDailyCounter(day, start);
        // One statement updates the counter and records the call, so concurrent servers cannot exceed the cap.
        const rows = (await prisma.$queryRawUnsafe(
          `WITH reserved AS (
             UPDATE "InstagramApiDailyCounter"
                SET calls = calls + $2
              WHERE day = $1 AND calls + $2 <= $3
              RETURNING calls
           )
           INSERT INTO "InstagramApiUsage"(id,"connectionId",source,calls,"createdAt")
           SELECT $4,$5,$6,$2,$7 FROM reserved
           RETURNING id`,
          day,
          entry.calls,
          cap,
          entry.id ?? crypto.randomUUID(),
          entry.connectionId,
          entry.source,
          entry.createdAt,
        )) as Array<{ id: string }>;
        return rows.length === 1;
      },
      async usedSince(at) {
        const rows = (await prisma.$queryRawUnsafe(
          `SELECT COALESCE(SUM(calls), 0)::int AS used FROM "InstagramApiUsage" WHERE "createdAt" >= $1`,
          at,
        )) as Array<{ used: number }>;
        return Number(rows[0]?.used ?? 0);
      },
    };
  }
  return sqlLedger;
}