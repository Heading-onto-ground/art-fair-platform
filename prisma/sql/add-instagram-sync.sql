-- V6 Instagram sync: additive tables only (derived from prisma migrate diff against origin/main).
-- NOT APPLIED to any production database. Apply only after a verified PostgreSQL backup and Meta policy sign-off.
-- Safe to retry: tables, indexes and foreign keys are created only when missing.
-- No existing table or column is altered, renamed, or dropped.
-- Verified in an isolated PGlite (PostgreSQL 17) by scripts/validate-instagram-sync-sql.mjs.
-- Instagram-derived rows (InstagramConnection, InstagramMedia) cascade when an ArtistProfile is deleted.
-- Deleting an Artwork only clears InstagramMedia.promotedArtworkId (SET NULL).

-- CreateTable
CREATE TABLE IF NOT EXISTS "InstagramConnection" (
    "id" TEXT NOT NULL,
    "artistProfileId" TEXT NOT NULL,
    "igUserId" TEXT NOT NULL,
    "igUsername" TEXT NOT NULL,
    "accountType" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "syncMode" TEXT NOT NULL DEFAULT 'SELECTED_ONLY',
    "syncTags" TEXT[],
    "autoSyncSince" TIMESTAMP(3),
    "tokenCipher" TEXT,
    "tokenIssuedAt" TIMESTAMP(3),
    "tokenExpiresAt" TIMESTAMP(3),
    "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSyncAt" TIMESTAMP(3),
    "lastSyncError" TEXT,
    "disconnectedAt" TIMESTAMP(3),

    CONSTRAINT "InstagramConnection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "InstagramMedia" (
    "id" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "artistProfileId" TEXT NOT NULL,
    "externalMediaId" TEXT NOT NULL,
    "permalink" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL,
    "mediaType" TEXT NOT NULL,
    "caption" TEXT,
    "hashtags" TEXT[],
    "mediaUrlCache" TEXT,
    "mediaUrlFetchedAt" TIMESTAMP(3),
    "childUrlCache" TEXT[],
    "status" TEXT NOT NULL DEFAULT 'CANDIDATE',
    "moderation" TEXT NOT NULL DEFAULT 'OK',
    "publishReason" TEXT,
    "consentedAt" TIMESTAMP(3),
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSyncedAt" TIMESTAMP(3) NOT NULL,
    "promotedArtworkId" TEXT,
    "promotionKind" TEXT,

    CONSTRAINT "InstagramMedia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "DiscoverReport" (
    "id" TEXT NOT NULL,
    "instagramMediaId" TEXT,
    "artworkId" TEXT,
    "reporterUserId" TEXT,
    "kind" TEXT NOT NULL,
    "note" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "DiscoverReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "InstagramDeletionRequest" (
    "id" TEXT NOT NULL,
    "confirmationCode" TEXT NOT NULL,
    "igUserId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'RECEIVED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "InstagramDeletionRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "InstagramConnection_artistProfileId_key" ON "InstagramConnection"("artistProfileId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "InstagramConnection_igUserId_key" ON "InstagramConnection"("igUserId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "InstagramConnection_status_tokenExpiresAt_idx" ON "InstagramConnection"("status", "tokenExpiresAt");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "InstagramMedia_promotedArtworkId_key" ON "InstagramMedia"("promotedArtworkId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "InstagramMedia_status_publishedAt_id_idx" ON "InstagramMedia"("status", "publishedAt" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "InstagramMedia_artistProfileId_publishedAt_idx" ON "InstagramMedia"("artistProfileId", "publishedAt" DESC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "InstagramMedia_hashtags_idx" ON "InstagramMedia" USING GIN ("hashtags");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "InstagramMedia_connectionId_externalMediaId_key" ON "InstagramMedia"("connectionId", "externalMediaId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "DiscoverReport_status_createdAt_idx" ON "DiscoverReport"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "InstagramDeletionRequest_confirmationCode_key" ON "InstagramDeletionRequest"("confirmationCode");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "InstagramDeletionRequest_igUserId_idx" ON "InstagramDeletionRequest"("igUserId");

-- A completed request must be able to drop the Instagram user id. This does not delete rows.
ALTER TABLE "InstagramDeletionRequest" ALTER COLUMN "igUserId" DROP NOT NULL;

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "InstagramConnection" ADD CONSTRAINT "InstagramConnection_artistProfileId_fkey" FOREIGN KEY ("artistProfileId") REFERENCES "ArtistProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "InstagramMedia" ADD CONSTRAINT "InstagramMedia_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "InstagramConnection"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "InstagramMedia" ADD CONSTRAINT "InstagramMedia_artistProfileId_fkey" FOREIGN KEY ("artistProfileId") REFERENCES "ArtistProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "InstagramMedia" ADD CONSTRAINT "InstagramMedia_promotedArtworkId_fkey" FOREIGN KEY ("promotedArtworkId") REFERENCES "Artwork"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Optional on production main, which has no DiscoverReport table. Skip instead of failing.
DO $$ BEGIN
  IF to_regclass('public."DiscoverReport"') IS NULL THEN
    RETURN;
  END IF;
  ALTER TABLE "DiscoverReport" ADD CONSTRAINT "DiscoverReport_instagramMediaId_fkey" FOREIGN KEY ("instagramMediaId") REFERENCES "InstagramMedia"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Account lock and call ledger. Additive, so an existing isolated database can be upgraded in place.
-- A lock expires on its own if the server stops before releasing it. Nothing here is applied to production.
ALTER TABLE "InstagramConnection" ADD COLUMN IF NOT EXISTS "syncLockToken" TEXT;
ALTER TABLE "InstagramConnection" ADD COLUMN IF NOT EXISTS "syncLockUntil" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "InstagramApiUsage" (
    "id" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "calls" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InstagramApiUsage_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "InstagramApiUsage_createdAt_idx" ON "InstagramApiUsage"("createdAt");

-- Map Facebook Login for Business / Instagram Login callback identifiers to the connected account.
ALTER TABLE "InstagramConnection" ADD COLUMN IF NOT EXISTS "metaUserId" TEXT;
CREATE INDEX IF NOT EXISTS "InstagramConnection_metaUserId_idx" ON "InstagramConnection"("metaUserId");

-- Atomic daily counter shared by OAuth, manual sync, automatic sync and embeds.
CREATE TABLE IF NOT EXISTS "InstagramApiDailyCounter" (
    "day" TEXT NOT NULL,
    "calls" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "InstagramApiDailyCounter_pkey" PRIMARY KEY ("day")
);
