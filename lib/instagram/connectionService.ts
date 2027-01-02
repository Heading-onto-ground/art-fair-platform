import type { ApiUsageLedger, ApiUsageSource, CallMeter } from "./apiBudget";
import { applyDisconnect, applyPlan } from "./applyPlan";
import { decryptToken, encryptToken } from "./security";
import { planSync } from "./syncPlanner";
import type { AccountSyncLock } from "./syncLock";
import { getAccountSyncLock, getProcessSyncLock } from "./syncLock";
import type { SyncMode } from "./types";
import { refreshLongLivedToken } from "./oauthClient";
import { fetchArtistMedia } from "./graphFetch";
import { loadInstagramConfig } from "./config";
import { getDeletionLedger, type DeletionLedger } from "./deletionLedger";
import { getInstagramAuthProvider } from "./providers";
import { fromSyncedRow, toConnectionRow, toSyncedRow } from "./mappers";
import type { InstagramStore, StoredConnection } from "./store/types";
import { newId } from "./store/memory";
import { budgetedHttp, createRuntimeBudget, withRuntimeBudget } from "./runtimeBudget";

function lockFor(store: InstagramStore, lock?: AccountSyncLock): AccountSyncLock {
  return lock ?? (store.kind === "sql" ? getAccountSyncLock() : getProcessSyncLock());
}

function sameConnection(current: StoredConnection | null, expected: StoredConnection): current is StoredConnection {
  return (
    !!current &&
    current.id === expected.id &&
    current.artistProfileId === expected.artistProfileId &&
    current.igUserId === expected.igUserId &&
    current.status === expected.status &&
    current.tokenCipher === expected.tokenCipher
  );
}

async function updateCurrent(
  store: InstagramStore,
  expected: StoredConnection,
  patch: Partial<StoredConnection>,
): Promise<boolean> {
  if (store.updateConnectionIfCurrent) return store.updateConnectionIfCurrent(expected, patch);
  const current = await store.getConnectionByArtist(expected.artistProfileId);
  if (!sameConnection(current, expected)) return false;
  await store.upsertConnection({ ...current, ...patch });
  return true;
}

export async function connectFromOAuthCode(
  store: InstagramStore,
  opts: {
    artistProfileId: string;
    code: string;
    now?: Date;
    deletionLedger?: DeletionLedger;
  },
): Promise<StoredConnection> {
  const config = loadInstagramConfig();
  if (!config) throw new Error("instagram_not_configured");
  const now = opts.now ?? new Date();
  const provider = getInstagramAuthProvider();
  if (!provider) throw new Error("instagram_provider_missing");
  const ledger = opts.deletionLedger ?? getDeletionLedger();

  const before = await store.getConnectionByArtist(opts.artistProfileId);
  const lock = lockFor(store);
  const handle = before ? await lock.tryAcquire(before.id, new Date()) : null;
  if (before && !handle) throw new Error("sync_in_progress");

  try {
    const budget = await createRuntimeBudget(store, before?.id ?? "oauth", "oauth");
    const tokens = await withRuntimeBudget(budget, async () => {
      if (config.mockOAuth && budget) await budget.consume();
      return provider.exchangeAuthorizationCode(opts.code, config.redirectUri);
    });
    const tokenCipher = encryptToken(tokens.accessToken, config.tokenEncKey);
    const accountType = tokens.accountType;

    const existing = await store.getConnectionByArtist(opts.artistProfileId);
    if (before ? !sameConnection(existing, before) : !!existing) throw new Error("connection_changed");
    if (await ledger.isHeld(tokens.igUserId)) throw new Error("deletion_hold");
    for (const subject of [tokens.igUserId, tokens.metaUserId]) {
      if (!subject) continue;
      const pending = await store.getDeletionByIgUser(subject);
      if (pending?.status === "RECEIVED") throw new Error("deletion_hold");
    }

    const switching = !!existing && existing.igUserId !== tokens.igUserId;
    if (
      switching &&
      existing &&
      (process.env.NEXT_PUBLIC_REVIEW_HOST === "1" || existing.status !== "DISCONNECTED")
    ) {
      throw new Error("instagram_account_mismatch");
    }

    const owner = await store.getConnectionByIgUser(tokens.igUserId);
    if (owner && owner.artistProfileId !== opts.artistProfileId) {
      if (owner.status !== "DISCONNECTED") throw new Error("instagram_account_already_connected");
      // The OAuth grant proves control of this account. Remove only the old disconnected record.
      await store.eraseMetaPlatformData(tokens.igUserId);
    }

    if (switching && existing) {
      await store.replaceMediaForConnection(existing.id, []);
    }

    const fresh = switching || existing?.status === "DISCONNECTED";
    const row: StoredConnection = {
      id: existing?.id ?? newId(),
      artistProfileId: opts.artistProfileId,
      igUserId: tokens.igUserId,
      metaUserId: tokens.metaUserId ?? (switching ? null : existing?.metaUserId ?? null),
      igUsername: tokens.igUsername,
      accountType,
      status: "ACTIVE",
      syncMode: fresh ? "SELECTED_ONLY" : existing?.syncMode ?? "SELECTED_ONLY",
      syncTags: fresh ? [] : existing?.syncTags ?? [],
      autoSyncSince: fresh ? null : existing?.autoSyncSince ?? null,
      tokenCipher,
      tokenIssuedAt: now,
      tokenExpiresAt: tokens.expiresAt,
      connectedAt: !fresh && existing ? existing.connectedAt : now,
      lastSyncAt: null,
      lastSyncError: null,
      disconnectedAt: null,
    };
    if (tokens.expiresAt && tokens.expiresAt.getTime() <= now.getTime()) throw new Error("token_expired");
    await store.upsertConnection(row);
    if (await ledger.isHeld(tokens.igUserId)) {
      await store.eraseMetaPlatformData(tokens.igUserId);
      throw new Error("deletion_hold");
    }
    return row;
  } finally {
    if (before && handle) await lock.release(before.id, handle.owner);
  }
}

export async function disconnectArtist(store: InstagramStore, artistProfileId: string, now = new Date()): Promise<void> {
  if (store.disconnectConnection) {
    await store.disconnectConnection(artistProfileId, now);
    return;
  }
  const conn = await store.getConnectionByArtist(artistProfileId);
  if (!conn) return;
  // Disable the connection first so an in-flight sync cannot publish its result.
  await store.upsertConnection({
    ...conn,
    status: "DISCONNECTED",
    tokenCipher: null,
    tokenIssuedAt: null,
    tokenExpiresAt: null,
    disconnectedAt: now,
    lastSyncError: null,
    syncMode: "SELECTED_ONLY",
    syncTags: [],
    autoSyncSince: null,
  });
  const media = (await store.listMedia(conn.id)).map(toSyncedRow);
  const purged = applyDisconnect(media, now).map((r) => {
    const stored = fromSyncedRow(r, conn.connectedAt);
    return {
      ...stored,
      publishReason: null,
      consentedAt: null,
      promotionKind: stored.promotionKind === "INSTAGRAM_REFERENCE" ? null : stored.promotionKind,
    };
  });
  await store.replaceMediaForConnection(conn.id, purged);
  await store.purgeConnectionContent(conn.id, now);
}

type SyncOptions = {
  selectedExternalIds?: string[];
  now?: Date;
  budget?: { maxPages: number; maxMedia: number };
  /** Same lock the automatic path holds, so the two cannot run together. */
  lock?: AccountSyncLock;
  /** Set when the caller already holds opts.lock for this connection. */
  heldLock?: boolean;
  meter?: CallMeter;
  ledger?: ApiUsageLedger;
  usageSource?: ApiUsageSource;
  deletionLedger?: DeletionLedger;
};

export async function runManualSync(
  store: InstagramStore,
  artistProfileId: string,
  opts: SyncOptions = {},
): Promise<{ imported: number; fetchComplete: boolean }> {
  const config = loadInstagramConfig();
  if (!config) throw new Error("instagram_not_configured");
  const now = opts.now ?? new Date();
  const conn = await store.getConnectionByArtist(artistProfileId);
  if (!conn || conn.status !== "ACTIVE") throw new Error("not_connected");
  const deletions = opts.deletionLedger ?? getDeletionLedger();
  if (await deletions.isHeld(conn.igUserId)) throw new Error("deletion_hold");
  const lock = lockFor(store, opts.lock);
  const handle = opts.heldLock ? null : await lock.tryAcquire(conn.id, opts.now ?? new Date());
  if (!opts.heldLock && !handle) throw new Error("sync_in_progress");
  const callsBefore = opts.meter?.count ?? 0;
  let runtime = null as Awaited<ReturnType<typeof createRuntimeBudget>>;
  try {
    const current = await store.getConnectionByArtist(artistProfileId);
    if (!sameConnection(current, conn)) throw new Error("connection_changed");
    runtime = await createRuntimeBudget(store, conn.id, opts.usageSource ?? "manual");
    return await withRuntimeBudget(runtime, async () => {
      let active = conn;
      const expire = async (reason: string): Promise<never> => {
        await updateCurrent(store, active, { status: "TOKEN_EXPIRED", lastSyncError: reason });
        throw new Error(reason === "token_invalid" ? "token_invalid" : "token_expired");
      };
      if (!active.tokenCipher) return expire("token_missing");
      if (active.tokenExpiresAt && active.tokenExpiresAt.getTime() <= now.getTime()) {
        return expire("token_expired");
      }

      const provider = getInstagramAuthProvider();
      if (provider && active.tokenCipher && provider.shouldRefreshToken(active, now)) {
        if (provider.kind === "instagram_login") {
          let refreshed;
          try {
            const plain = decryptToken(active.tokenCipher, config.tokenEncKey);
            if (config.mockOAuth && runtime) await runtime.consume();
            refreshed = await refreshLongLivedToken(plain, config, budgetedHttp());
            if (
              !refreshed.access_token ||
              !Number.isFinite(refreshed.expires_in) ||
              refreshed.expires_in <= 0
            ) {
              throw new Error("refresh_invalid");
            }
          } catch (error) {
            if (
              error instanceof Error &&
              (error.message === "api_budget_exceeded" || error.message === "usage_ledger_unavailable")
            ) {
              throw error;
            }
            return expire("token_refresh_failed");
          }
          const patch = {
            tokenCipher: encryptToken(refreshed.access_token, config.tokenEncKey),
            tokenIssuedAt: now,
            tokenExpiresAt: new Date(now.getTime() + refreshed.expires_in * 1000),
          };
          if (!(await updateCurrent(store, active, patch))) throw new Error("connection_changed");
          active = { ...active, ...patch };
        } else {
          return expire("token_expired");
        }
      }

      let fetched;
      try {
        fetched = await fetchArtistMedia(config, {
          igUserId: active.igUserId,
          tokenCipher: active.tokenCipher,
          username: active.igUsername,
          budget: opts.budget,
          meter: runtime ? undefined : opts.meter,
        });
      } catch (error) {
        if (error instanceof Error && (error.message === "token_invalid" || error.message === "token_missing")) {
          return expire(error.message);
        }
        throw error;
      }

      if (await deletions.isHeld(active.igUserId)) {
        await store.eraseMetaPlatformData(active.igUserId);
        throw new Error("deletion_hold");
      }
      const freshConn = await store.getConnectionByArtist(artistProfileId);
      if (!sameConnection(freshConn, active)) throw new Error("connection_changed");

      const previous = await store.listMedia(freshConn.id);
      const existing = previous.map(toSyncedRow);
      const connectionRow = toConnectionRow(freshConn);
      const plan = planSync({
        connection: connectionRow,
        existing,
        fetched: fetched.media,
        fetchComplete: fetched.fetchComplete,
        selectedExternalIds: opts.selectedExternalIds,
      });
      const merged = applyPlan(existing, plan, connectionRow, now, newId);
      const stored = merged.map((r) => {
        const prev = previous.find((e) => e.id === r.id);
        return fromSyncedRow(r, prev ? prev.importedAt : now);
      });
      const updated = {
        ...freshConn,
        lastSyncAt: now,
        lastSyncError: fetched.stop === "error" ? "incomplete_fetch" : null,
      };
      if (store.commitSync) {
        await store.commitSync(freshConn, previous, stored, updated);
      } else {
        const latest = await store.listMedia(freshConn.id);
        const latestById = new Map(latest.map((m) => [m.id, m]));
        const previousById = new Map(previous.map((m) => [m.id, m]));
        const safe = stored.flatMap((r) => {
          const old = previousById.get(r.id);
          const currentMedia = latestById.get(r.id);
          if (old && !currentMedia) return [];
          if (
            old &&
            currentMedia &&
            (old.status !== currentMedia.status ||
              old.promotionKind !== currentMedia.promotionKind ||
              old.moderation !== currentMedia.moderation)
          ) {
            const purged = r.status === "SOURCE_REMOVED" || r.status === "DISCONNECTED";
            return [{
              ...r,
              status: purged ? r.status : currentMedia.status,
              moderation: currentMedia.moderation,
              promotionKind: currentMedia.promotionKind,
              publishReason: purged ? null : currentMedia.publishReason,
              consentedAt: purged ? null : currentMedia.consentedAt,
            }];
          }
          return [r];
        });
        await store.replaceMediaForConnection(freshConn.id, safe);
        if (!(await updateCurrent(store, freshConn, {
          lastSyncAt: updated.lastSyncAt,
          lastSyncError: updated.lastSyncError,
        }))) {
          throw new Error("connection_changed");
        }
      }
      if (await deletions.isHeld(active.igUserId)) {
        await store.eraseMetaPlatformData(active.igUserId);
        throw new Error("deletion_hold");
      }
      return { imported: plan.toCreate.length + plan.toUpdate.length, fetchComplete: fetched.fetchComplete };
    });
  } finally {
    try {
      const delta = (opts.meter?.count ?? 0) - callsBefore;
      if (delta > 0 && opts.ledger) {
        await opts.ledger.record({
          connectionId: conn.id,
          source: opts.usageSource ?? "manual",
          calls: delta,
          createdAt: now,
        });
      }
    } finally {
      if (handle) await lock.release(conn.id, handle.owner);
    }
  }
}

export async function updateSyncSettings(
  store: InstagramStore,
  artistProfileId: string,
  patch: { syncMode?: SyncMode; syncTags?: string[]; autoSyncSince?: Date | null },
): Promise<void> {
  const conn = await store.getConnectionByArtist(artistProfileId);
  if (!conn || conn.status !== "ACTIVE") throw new Error("not_connected");
  if (patch.syncMode && !["PRIVATE", "SELECTED_ONLY", "TAGGED", "ALL_NEW", "AUTO_PUBLIC"].includes(patch.syncMode)) {
    throw new Error("invalid_sync_mode");
  }
  if (patch.autoSyncSince && Number.isNaN(patch.autoSyncSince.getTime())) throw new Error("invalid_sync_date");
  const ok = await updateCurrent(store, conn, {
    syncMode: patch.syncMode ?? conn.syncMode,
    syncTags: patch.syncTags ?? conn.syncTags,
    autoSyncSince: patch.autoSyncSince !== undefined ? patch.autoSyncSince : conn.autoSyncSince,
  });
  if (!ok) throw new Error("connection_changed");
}

export async function setMediaSelection(
  store: InstagramStore,
  artistProfileId: string,
  selections: { externalMediaId: string; publish: boolean; portfolioReference?: boolean }[],
  now = new Date(),
): Promise<void> {
  const conn = await store.getConnectionByArtist(artistProfileId);
  if (!conn || conn.status === "DISCONNECTED" || conn.status === "REVOKED") throw new Error("not_connected");
  if (await getDeletionLedger().isHeld(conn.igUserId)) throw new Error("deletion_hold");
  const media = await store.listMedia(conn.id);
  const byExternal = new Map(media.map((m) => [m.externalMediaId, m]));
  const changes = new Map<string, (typeof media)[number]>();
  for (const sel of selections) {
    const row = byExternal.get(sel.externalMediaId);
    if (!row || row.artistProfileId !== artistProfileId || row.connectionId !== conn.id) {
      throw new Error("media_not_found");
    }
    if (row.status === "SOURCE_REMOVED" || row.status === "DISCONNECTED") {
      throw new Error("media_not_available");
    }
    if (sel.publish && conn.status !== "ACTIVE") throw new Error("not_connected");
    if (sel.publish) {
      if (row.status !== "PUBLISHED" || !row.consentedAt) {
        row.status = "PUBLISHED";
        row.publishReason = "ARTIST_SELECTED";
        row.consentedAt = now;
      }
    } else {
      row.status = "CANDIDATE";
      row.publishReason = null;
      row.consentedAt = null;
    }
    if (sel.publish && sel.portfolioReference) {
      row.promotionKind = "INSTAGRAM_REFERENCE";
    } else if (row.promotionKind === "INSTAGRAM_REFERENCE") {
      row.promotionKind = null;
      row.promotedArtworkId = null;
    }
    changes.set(row.id, row);
  }
  const rows = Array.from(changes.values());
  if (store.saveSelection) {
    await store.saveSelection(conn, rows);
  } else {
    for (const row of rows) await store.updateMedia(row);
  }
}
