import type { SyncMode, ConnectionStatus, MediaStatus, PromotionKind, PublishReason, ModerationState, IgMediaType } from "../types";

export type StoredConnection = {
  id: string;
  artistProfileId: string;
  igUserId: string;
  /** App-scoped identifier sent by Meta deauthorization and deletion callbacks. */
  metaUserId?: string | null;
  igUsername: string;
  accountType: "Business" | "Media_Creator";
  status: ConnectionStatus;
  syncMode: SyncMode;
  syncTags: string[];
  autoSyncSince: Date | null;
  tokenCipher: string | null;
  tokenIssuedAt: Date | null;
  tokenExpiresAt: Date | null;
  connectedAt: Date;
  lastSyncAt: Date | null;
  lastSyncError: string | null;
  disconnectedAt: Date | null;
};

export type StoredMedia = {
  id: string;
  connectionId: string;
  artistProfileId: string;
  externalMediaId: string;
  permalink: string;
  publishedAt: Date;
  mediaType: IgMediaType;
  caption: string | null;
  hashtags: string[];
  mediaUrlCache: string | null;
  mediaUrlFetchedAt: Date | null;
  childUrlCache: string[];
  status: MediaStatus;
  moderation: ModerationState;
  publishReason: PublishReason | null;
  consentedAt: Date | null;
  importedAt: Date;
  lastSyncedAt: Date;
  promotedArtworkId: string | null;
  promotionKind: PromotionKind | null;
};

export type DeletionRequestRow = {
  id: string;
  confirmationCode: string;
  /** Null once the request is complete. Kept only while a retry still needs to find the account. */
  igUserId: string | null;
  status: "RECEIVED" | "COMPLETED";
  createdAt: Date;
  completedAt: Date | null;
};

export type InstagramStore = {
  kind?: "sql" | "memory";
  getConnectionByArtist(artistProfileId: string): Promise<StoredConnection | null>;
  listConnections(): Promise<StoredConnection[]>;
  getConnectionByIgUser(igUserId: string): Promise<StoredConnection | null>;
  upsertConnection(row: StoredConnection): Promise<void>;
  listMedia(connectionId: string): Promise<StoredMedia[]>;
  replaceMediaForConnection(connectionId: string, rows: StoredMedia[]): Promise<void>;
  getMediaById(id: string): Promise<StoredMedia | null>;
  updateMedia(row: StoredMedia): Promise<void>;
  recordDeletionRequest(row: DeletionRequestRow): Promise<void>;
  getDeletionByCode(code: string): Promise<DeletionRequestRow | null>;
  getDeletionByIgUser(igUserId: string): Promise<DeletionRequestRow | null>;
  completeDeletion(code: string, at: Date): Promise<void>;
  /**
   * Delete Instagram data received from Meta for this user.
   * A ROB account is not stored here and is not deleted.
   * Returns "none" when no connection exists.
   */
  eraseMetaPlatformData(igUserId: string): Promise<"erased" | "none">;
  /** Remove OAuth tokens and post content, but keep the connection and post identifiers. */
  purgeConnectionContent(connectionId: string, at: Date): Promise<void>;
  /** Atomically save a sync only if the same authorization is still active. */
  commitSync?(expected: StoredConnection, previous: StoredMedia[], next: StoredMedia[], updated: StoredConnection): Promise<void>;
  /** Atomically update one connection only if it has not changed authorization. */
  updateConnectionIfCurrent?(expected: StoredConnection, patch: Partial<StoredConnection>): Promise<boolean>;
  findConnectionsByMetaSubject?(subject: string): Promise<StoredConnection[]>;
  disconnectConnection?(artistProfileId: string, at: Date): Promise<void>;
  saveSelection?(expected: StoredConnection, rows: StoredMedia[]): Promise<void>;
};