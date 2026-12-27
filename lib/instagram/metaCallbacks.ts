import crypto from "crypto";
import { parseSignedRequest } from "./security";
import { loadInstagramConfig, publicBaseUrl } from "./config";
import type { InstagramStore, StoredConnection } from "./store/types";
import { disconnectArtist } from "./connectionService";
import { getDeletionLedger, type DeletionLedger } from "./deletionLedger";
import { newId } from "./store/memory";

async function eraseOne(
  store: InstagramStore,
  igUserId: string,
  confirmationCode: string,
  now: Date,
  ledger: DeletionLedger,
): Promise<void> {
  // Persist the independent tombstone first so a crash or restore cannot expose the data.
  try {
    await ledger.recordCompleted({ igUserId, confirmationCode, at: now });
    if (ledger.recordDeletedPermalinks) {
      const conn = await store.getConnectionByIgUser(igUserId);
      if (conn) {
        const media = await store.listMedia(conn.id);
        await ledger.recordDeletedPermalinks(media.map((m) => m.permalink), confirmationCode, now);
      }
    }
  } catch (error) {
    // Hide and purge content, retaining only the connection mapping needed for a retry.
    const conn = await store.getConnectionByIgUser(igUserId);
    if (conn) await disconnectArtist(store, conn.artistProfileId, now);
    throw error;
  }
  await store.eraseMetaPlatformData(igUserId);
}

async function findSubjects(store: InstagramStore, subject: string): Promise<StoredConnection[]> {
  if (store.findConnectionsByMetaSubject) return store.findConnectionsByMetaSubject(subject);
  return (await store.listConnections()).filter((c) => c.igUserId === subject || c.metaUserId === subject);
}

export function newConfirmationCode(): string {
  return crypto.randomBytes(9).toString("hex");
}

export async function handleDeauthorize(
  store: InstagramStore,
  signedRequest: string,
): Promise<{ ok: boolean; reason?: string; igUserId?: string }> {
  const config = loadInstagramConfig();
  if (!config) return { ok: false, reason: "not_configured" };
  const parsed = parseSignedRequest(signedRequest, config.appSecret);
  if (!parsed) return { ok: false, reason: "bad_signature" };
  const connections = await findSubjects(store, parsed.userId);
  for (const conn of connections) await disconnectArtist(store, conn.artistProfileId);
  return { ok: true, igUserId: parsed.userId };
}

export async function deleteInstagramSubject(
  store: InstagramStore,
  subject: string,
  now = new Date(),
  ledger: DeletionLedger = getDeletionLedger(),
): Promise<{ confirmation_code: string; url: string; igUserId: string }> {
  const connections = await findSubjects(store, subject);
  const targets = connections.length > 0 ? connections.map((c) => c.igUserId) : [subject];

  const existing = await store.getDeletionByIgUser(subject);
  if (existing?.status === "COMPLETED" && connections.length === 0) {
    return {
      confirmation_code: existing.confirmationCode,
      url: deletionStatusUrl(existing.confirmationCode),
      igUserId: subject,
    };
  }

  const confirmation_code = existing?.status === "RECEIVED" ? existing.confirmationCode : newConfirmationCode();
  if (existing?.status !== "RECEIVED") {
    await store.recordDeletionRequest({
      id: newId(),
      confirmationCode: confirmation_code,
      igUserId: subject,
      status: "RECEIVED",
      createdAt: now,
      completedAt: null,
    });
  }

  try {
    // Record every target before erasing, including when the callback uses a Facebook subject id.
    let firstError: unknown = null;
    for (const target of Array.from(new Set(targets))) {
      try {
        await eraseOne(store, target, confirmation_code, now, ledger);
      } catch (error) {
        firstError = firstError ?? error;
      }
    }
    if (firstError) throw firstError;
    await store.completeDeletion(confirmation_code, now);
  } catch {
    // The request stays RECEIVED. Meta still receives the status URL.
  }

  return {
    confirmation_code,
    url: deletionStatusUrl(confirmation_code),
    igUserId: subject,
  };
}

export async function handleDataDeletion(
  store: InstagramStore,
  signedRequest: string,
  now = new Date(),
  ledger: DeletionLedger = getDeletionLedger(),
): Promise<
  | { ok: true; confirmation_code: string; url: string; igUserId: string }
  | { ok: false; reason: string }
> {
  const config = loadInstagramConfig();
  if (!config) return { ok: false, reason: "not_configured" };
  const parsed = parseSignedRequest(signedRequest, config.appSecret);
  if (!parsed) return { ok: false, reason: "bad_signature" };
  const result = await deleteInstagramSubject(store, parsed.userId, now, ledger);
  return { ok: true, ...result };
}

export function deletionStatusUrl(code: string): string {
  return `${publicBaseUrl()}/data-deletion/status?code=${encodeURIComponent(code)}`;
}
