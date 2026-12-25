-- Additive Artist Promotion Desk tables for Phase 2.
-- Apply only to an isolated preview database after a verified backup.
-- Do not apply to production without a separate approval.
-- Safe to retry: tables, indexes, and foreign keys are created only when missing.
-- Does not create gallery master rows and does not alter ArtistProfile, Artwork, or public flags.

CREATE TABLE IF NOT EXISTS "PromotionContentItem" (
  "id" TEXT NOT NULL,
  "enrollmentId" TEXT NOT NULL,
  "artworkId" TEXT,
  "contentType" TEXT NOT NULL,
  "platform" TEXT,
  "title" TEXT NOT NULL,
  "planNotes" TEXT,
  "status" TEXT NOT NULL DEFAULT 'planned',
  "publishUrl" TEXT,
  "publishedAt" TIMESTAMP(3),
  "viewCount" INTEGER,
  "likeCount" INTEGER,
  "commentCount" INTEGER,
  "saveCount" INTEGER,
  "shareCount" INTEGER,
  "productionMinutes" INTEGER,
  "productionCost" INTEGER,
  "metricsMeasuredAt" TIMESTAMP(3),
  "metricsSource" TEXT,
  "provenance" TEXT NOT NULL DEFAULT 'OPERATOR_RECORDED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PromotionContentItem_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PromotionContentItem_enrollmentId_status_idx"
  ON "PromotionContentItem"("enrollmentId", "status");
CREATE INDEX IF NOT EXISTS "PromotionContentItem_artworkId_idx"
  ON "PromotionContentItem"("artworkId");
CREATE INDEX IF NOT EXISTS "PromotionContentItem_publishedAt_idx"
  ON "PromotionContentItem"("publishedAt");

DO $$ BEGIN
  ALTER TABLE "PromotionContentItem"
    ADD CONSTRAINT "PromotionContentItem_enrollmentId_fkey"
    FOREIGN KEY ("enrollmentId") REFERENCES "PromotionEnrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionContentItem"
    ADD CONSTRAINT "PromotionContentItem_artworkId_fkey"
    FOREIGN KEY ("artworkId") REFERENCES "Artwork"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "PromotionGalleryTarget" (
  "id" TEXT NOT NULL,
  "enrollmentId" TEXT NOT NULL,
  "artworkId" TEXT,
  "sourceType" TEXT NOT NULL,
  "sourceId" TEXT NOT NULL,
  "galleryName" TEXT NOT NULL,
  "country" TEXT,
  "city" TEXT,
  "website" TEXT,
  "officialContact" TEXT,
  "exhibitionFocus" TEXT,
  "representedArtists" TEXT,
  "introductionReason" TEXT,
  "fitRationale" TEXT,
  "sourceLinks" TEXT,
  "researchedAt" TIMESTAMP(3),
  "contactVerifiedAt" TIMESTAMP(3),
  "status" TEXT NOT NULL DEFAULT 'candidate',
  "holdReason" TEXT,
  "excludeReason" TEXT,
  "contactReady" BOOLEAN NOT NULL DEFAULT false,
  "contactBlocked" BOOLEAN NOT NULL DEFAULT false,
  "provenance" TEXT NOT NULL DEFAULT 'OPERATOR_RECORDED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PromotionGalleryTarget_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PromotionGalleryTarget_enrollmentId_sourceType_sourceId_key"
  ON "PromotionGalleryTarget"("enrollmentId", "sourceType", "sourceId");
CREATE INDEX IF NOT EXISTS "PromotionGalleryTarget_enrollmentId_status_idx"
  ON "PromotionGalleryTarget"("enrollmentId", "status");
CREATE INDEX IF NOT EXISTS "PromotionGalleryTarget_country_city_idx"
  ON "PromotionGalleryTarget"("country", "city");
CREATE INDEX IF NOT EXISTS "PromotionGalleryTarget_artworkId_idx"
  ON "PromotionGalleryTarget"("artworkId");

DO $$ BEGIN
  ALTER TABLE "PromotionGalleryTarget"
    ADD CONSTRAINT "PromotionGalleryTarget_enrollmentId_fkey"
    FOREIGN KEY ("enrollmentId") REFERENCES "PromotionEnrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionGalleryTarget"
    ADD CONSTRAINT "PromotionGalleryTarget_artworkId_fkey"
    FOREIGN KEY ("artworkId") REFERENCES "Artwork"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "PromotionGalleryTargetWork" (
  "id" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "artworkId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PromotionGalleryTargetWork_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PromotionGalleryTargetWork_targetId_artworkId_key"
  ON "PromotionGalleryTargetWork"("targetId", "artworkId");
CREATE INDEX IF NOT EXISTS "PromotionGalleryTargetWork_artworkId_idx"
  ON "PromotionGalleryTargetWork"("artworkId");

DO $$ BEGIN
  ALTER TABLE "PromotionGalleryTargetWork"
    ADD CONSTRAINT "PromotionGalleryTargetWork_targetId_fkey"
    FOREIGN KEY ("targetId") REFERENCES "PromotionGalleryTarget"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionGalleryTargetWork"
    ADD CONSTRAINT "PromotionGalleryTargetWork_artworkId_fkey"
    FOREIGN KEY ("artworkId") REFERENCES "Artwork"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
