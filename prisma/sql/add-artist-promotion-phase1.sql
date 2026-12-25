-- Additive Artist Promotion Desk tables for Phase 1.
-- Apply only to an isolated preview database after a verified backup.
-- Do not apply to production without a separate approval.
-- Safe to retry: tables, indexes, and foreign keys are created only when missing.
-- Does not alter ArtistProfile, Artwork, ArtworkSeries, ArtistEntity, or public portfolio flags.

CREATE TABLE IF NOT EXISTS "PromotionEnrollment" (
  "id" TEXT NOT NULL,
  "artistProfileId" TEXT NOT NULL,
  "artistEntityId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "startsAt" TIMESTAMP(3),
  "endsAt" TIMESTAMP(3),
  "consentAt" TIMESTAMP(3),
  "notes" TEXT,
  "provenance" TEXT NOT NULL DEFAULT 'OPERATOR_RECORDED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PromotionEnrollment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PromotionEnrollment_artistProfileId_key"
  ON "PromotionEnrollment"("artistProfileId");
CREATE INDEX IF NOT EXISTS "PromotionEnrollment_status_idx"
  ON "PromotionEnrollment"("status");
CREATE INDEX IF NOT EXISTS "PromotionEnrollment_artistEntityId_idx"
  ON "PromotionEnrollment"("artistEntityId");

DO $$ BEGIN
  ALTER TABLE "PromotionEnrollment"
    ADD CONSTRAINT "PromotionEnrollment_artistProfileId_fkey"
    FOREIGN KEY ("artistProfileId") REFERENCES "ArtistProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionEnrollment"
    ADD CONSTRAINT "PromotionEnrollment_artistEntityId_fkey"
    FOREIGN KEY ("artistEntityId") REFERENCES "ArtistEntity"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "PromotionSelectedWork" (
  "id" TEXT NOT NULL,
  "enrollmentId" TEXT NOT NULL,
  "artworkId" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "note" TEXT,
  "provenance" TEXT NOT NULL DEFAULT 'OPERATOR_RECORDED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PromotionSelectedWork_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PromotionSelectedWork_enrollmentId_artworkId_key"
  ON "PromotionSelectedWork"("enrollmentId", "artworkId");
CREATE INDEX IF NOT EXISTS "PromotionSelectedWork_artworkId_idx"
  ON "PromotionSelectedWork"("artworkId");

DO $$ BEGIN
  ALTER TABLE "PromotionSelectedWork"
    ADD CONSTRAINT "PromotionSelectedWork_enrollmentId_fkey"
    FOREIGN KEY ("enrollmentId") REFERENCES "PromotionEnrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionSelectedWork"
    ADD CONSTRAINT "PromotionSelectedWork_artworkId_fkey"
    FOREIGN KEY ("artworkId") REFERENCES "Artwork"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
