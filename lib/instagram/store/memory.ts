import crypto from "crypto";
import type { DeletionRequestRow, InstagramStore, StoredConnection, StoredMedia } from "./types";

function clone<T>(v: T): T {
  return structuredClone(v);
}

export class MemoryInstagramStore implements InstagramStore {
  private connections = new Map<string, StoredConnection>();
  private byArtist = new Map<string, string>();
  private byIgUser = new Map<string, string>();
  private media = new Map<string, StoredMedia[]>();
  private deletions = new Map<string, DeletionRequestRow>();
  private deletionByUser = new Map<string, string>();

  async listConnections(): Promise<StoredConnection[]> {
    return [...this.connections.values()].map(clone);
  }

  async getConnectionByArtist(artistProfileId: string): Promise<StoredConnection | null> {
    const id = this.byArtist.get(artistProfileId);
    if (!id) return null;
    const row = this.connections.get(id);
    return row ? clone(row) : null;
  }

  async getConnectionByIgUser(igUserId: string): Promise<StoredConnection | null> {
    const id = this.byIgUser.get(igUserId);
    if (!id) return null;
    const row = this.connections.get(id);
    return row ? clone(row) : null;
  }

  async upsertConnection(row: StoredConnection): Promise<void> {
    const previous = this.connections.get(row.id);
    if (previous && previous.igUserId !== row.igUserId && this.byIgUser.get(previous.igUserId) === row.id) {
      this.byIgUser.delete(previous.igUserId);
    }
    this.connections.set(row.id, clone(row));
    this.byArtist.set(row.artistProfileId, row.id);
    this.byIgUser.set(row.igUserId, row.id);
    if (!this.media.has(row.id)) this.media.set(row.id, []);
  }

  async listMedia(connectionId: string): Promise<StoredMedia[]> {
    return (this.media.get(connectionId) ?? []).map(clone);
  }

  async replaceMediaForConnection(connectionId: string, rows: StoredMedia[]): Promise<void> {
    this.media.set(
      connectionId,
      rows.map(clone),
    );
  }

  async getMediaById(id: string): Promise<StoredMedia | null> {
    for (const list of this.media.values()) {
      const hit = list.find((r) => r.id === id);
      if (hit) return clone(hit);
    }
    return null;
  }

  async updateMedia(row: StoredMedia): Promise<void> {
    const list = this.media.get(row.connectionId);
    if (!list) throw new Error("connection_not_found");
    const idx = list.findIndex((r) => r.id === row.id);
    if (idx < 0) throw new Error("media_not_found");
    list[idx] = clone(row);
  }

  async recordDeletionRequest(row: DeletionRequestRow): Promise<void> {
    this.deletions.set(row.confirmationCode, clone(row));
    if (row.igUserId) this.deletionByUser.set(row.igUserId, row.confirmationCode);
  }

  async getDeletionByCode(code: string): Promise<DeletionRequestRow | null> {
    const row = this.deletions.get(code);
    return row ? clone(row) : null;
  }

  async getDeletionByIgUser(igUserId: string): Promise<DeletionRequestRow | null> {
    const code = this.deletionByUser.get(igUserId);
    if (!code) return null;
    return this.getDeletionByCode(code);
  }

  async completeDeletion(code: string, at: Date): Promise<void> {
    const row = this.deletions.get(code);
    if (!row) return;
    if (row.igUserId) this.deletionByUser.delete(row.igUserId);
    row.status = "COMPLETED";
    row.completedAt = at;
    row.igUserId = null;
  }

  async eraseMetaPlatformData(igUserId: string): Promise<"erased" | "none"> {
    const id = this.byIgUser.get(igUserId);
    if (!id) return "none";
    const row = this.connections.get(id);
    this.media.delete(id);
    this.connections.delete(id);
    this.byIgUser.delete(igUserId);
    if (row) this.byArtist.delete(row.artistProfileId);
    return "erased";
  }

  async purgeConnectionContent(connectionId: string, at: Date): Promise<void> {
    const rows = this.media.get(connectionId) ?? [];
    this.media.set(
      connectionId,
      rows.map((r) => ({
        ...r,
        caption: null,
        hashtags: [],
        mediaUrlCache: null,
        mediaUrlFetchedAt: null,
        childUrlCache: [],
        status: r.status === "SOURCE_REMOVED" ? "SOURCE_REMOVED" : "DISCONNECTED",
        publishReason: null,
        consentedAt: null,
        lastSyncedAt: at,
      })),
    );
  }
}

const g = globalThis as unknown as { __robInstagramMemoryStore?: MemoryInstagramStore };

export function getMemoryInstagramStore(): MemoryInstagramStore {
  if (!g.__robInstagramMemoryStore) g.__robInstagramMemoryStore = new MemoryInstagramStore();
  return g.__robInstagramMemoryStore;
}

export function newId(): string {
  return crypto.randomBytes(12).toString("hex");
}