-- Additive Artist Promotion Desk tables for Phase 4.
-- Apply only to an isolated preview database after a verified backup.
-- Do not apply to production without a separate approval.
-- Safe to retry: tables, indexes, and foreign keys are created only when missing.

CREATE TABLE IF NOT EXISTS "PromotionReply" (
  "id" TEXT NOT NULL,
  "enrollmentId" TEXT NOT NULL,
  "artistProfileId" TEXT NOT NULL,
  "artistEntityId" TEXT,
  "galleryTargetId" TEXT NOT NULL,
  "contactEventId" TEXT NOT NULL,
  "galleryProfileId" TEXT,
  "spaceId" TEXT,
  "directoryId" TEXT,
  "artistEntityRef" TEXT,
  "galleryProfileRef" TEXT,
  "spaceRef" TEXT,
  "repliedAt" TIMESTAMP(3) NOT NULL,
  "channel" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "informationRequest" TEXT,
  "meetingRequest" TEXT,
  "declineReason" TEXT,
  "followUpRequest" TEXT,
  "followUpAt" TIMESTAMP(3),
  "followUpCompletedAt" TIMESTAMP(3),
  "evidence" TEXT NOT NULL,
  "dedupeKey" TEXT NOT NULL,
  "provenance" TEXT NOT NULL DEFAULT 'OPERATOR_RECORDED',
  "recordedBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PromotionReply_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PromotionReply_dedupeKey_key" ON "PromotionReply"("dedupeKey");
CREATE INDEX IF NOT EXISTS "PromotionReply_enrollmentId_repliedAt_idx" ON "PromotionReply"("enrollmentId", "repliedAt");
CREATE INDEX IF NOT EXISTS "PromotionReply_galleryTargetId_idx" ON "PromotionReply"("galleryTargetId");
CREATE INDEX IF NOT EXISTS "PromotionReply_contactEventId_idx" ON "PromotionReply"("contactEventId");
CREATE INDEX IF NOT EXISTS "PromotionReply_artistProfileId_idx" ON "PromotionReply"("artistProfileId");
CREATE INDEX IF NOT EXISTS "PromotionReply_artistEntityId_idx" ON "PromotionReply"("artistEntityId");
CREATE INDEX IF NOT EXISTS "PromotionReply_galleryProfileId_idx" ON "PromotionReply"("galleryProfileId");
CREATE INDEX IF NOT EXISTS "PromotionReply_spaceId_idx" ON "PromotionReply"("spaceId");

CREATE TABLE IF NOT EXISTS "PromotionNoReply" (
  "id" TEXT NOT NULL,
  "enrollmentId" TEXT NOT NULL,
  "artistProfileId" TEXT NOT NULL,
  "artistEntityId" TEXT,
  "galleryTargetId" TEXT NOT NULL,
  "contactEventId" TEXT NOT NULL,
  "galleryProfileId" TEXT,
  "spaceId" TEXT,
  "directoryId" TEXT,
  "artistEntityRef" TEXT,
  "galleryProfileRef" TEXT,
  "spaceRef" TEXT,
  "checkedAt" TIMESTAMP(3) NOT NULL,
  "notes" TEXT,
  "evidence" TEXT NOT NULL,
  "followUpAt" TIMESTAMP(3),
  "followUpCompletedAt" TIMESTAMP(3),
  "provenance" TEXT NOT NULL DEFAULT 'OPERATOR_RECORDED',
  "recordedBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PromotionNoReply_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PromotionNoReply_contactEventId_key" ON "PromotionNoReply"("contactEventId");
CREATE INDEX IF NOT EXISTS "PromotionNoReply_enrollmentId_checkedAt_idx" ON "PromotionNoReply"("enrollmentId", "checkedAt");
CREATE INDEX IF NOT EXISTS "PromotionNoReply_galleryTargetId_idx" ON "PromotionNoReply"("galleryTargetId");
CREATE INDEX IF NOT EXISTS "PromotionNoReply_artistProfileId_idx" ON "PromotionNoReply"("artistProfileId");
CREATE INDEX IF NOT EXISTS "PromotionNoReply_artistEntityId_idx" ON "PromotionNoReply"("artistEntityId");
CREATE INDEX IF NOT EXISTS "PromotionNoReply_galleryProfileId_idx" ON "PromotionNoReply"("galleryProfileId");
CREATE INDEX IF NOT EXISTS "PromotionNoReply_spaceId_idx" ON "PromotionNoReply"("spaceId");

CREATE TABLE IF NOT EXISTS "PromotionOutcome" (
  "id" TEXT NOT NULL,
  "enrollmentId" TEXT NOT NULL,
  "artistProfileId" TEXT NOT NULL,
  "artistEntityId" TEXT,
  "galleryTargetId" TEXT NOT NULL,
  "contactEventId" TEXT NOT NULL,
  "galleryProfileId" TEXT,
  "spaceId" TEXT,
  "directoryId" TEXT,
  "artistEntityRef" TEXT,
  "galleryProfileRef" TEXT,
  "spaceRef" TEXT,
  "replyId" TEXT,
  "exhibitionId" TEXT,
  "artEventId" TEXT,
  "replyRef" TEXT,
  "exhibitionRef" TEXT,
  "artEventRef" TEXT,
  "category" TEXT NOT NULL,
  "stage" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "summary" TEXT,
  "occurredAt" TIMESTAMP(3) NOT NULL,
  "scheduledAt" TIMESTAMP(3),
  "confirmed" BOOLEAN NOT NULL DEFAULT false,
  "closureReason" TEXT,
  "followUpAt" TIMESTAMP(3),
  "followUpCompletedAt" TIMESTAMP(3),
  "evidence" TEXT NOT NULL,
  "dedupeKey" TEXT NOT NULL,
  "provenance" TEXT NOT NULL DEFAULT 'OPERATOR_RECORDED',
  "recordedBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PromotionOutcome_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PromotionOutcome_dedupeKey_key" ON "PromotionOutcome"("dedupeKey");
CREATE INDEX IF NOT EXISTS "PromotionOutcome_enrollmentId_stage_idx" ON "PromotionOutcome"("enrollmentId", "stage");
CREATE INDEX IF NOT EXISTS "PromotionOutcome_galleryTargetId_idx" ON "PromotionOutcome"("galleryTargetId");
CREATE INDEX IF NOT EXISTS "PromotionOutcome_contactEventId_idx" ON "PromotionOutcome"("contactEventId");
CREATE INDEX IF NOT EXISTS "PromotionOutcome_exhibitionId_idx" ON "PromotionOutcome"("exhibitionId");
CREATE INDEX IF NOT EXISTS "PromotionOutcome_artistProfileId_idx" ON "PromotionOutcome"("artistProfileId");
CREATE INDEX IF NOT EXISTS "PromotionOutcome_artistEntityId_idx" ON "PromotionOutcome"("artistEntityId");
CREATE INDEX IF NOT EXISTS "PromotionOutcome_galleryProfileId_idx" ON "PromotionOutcome"("galleryProfileId");
CREATE INDEX IF NOT EXISTS "PromotionOutcome_spaceId_idx" ON "PromotionOutcome"("spaceId");
CREATE INDEX IF NOT EXISTS "PromotionOutcome_replyId_idx" ON "PromotionOutcome"("replyId");
CREATE INDEX IF NOT EXISTS "PromotionOutcome_artEventId_idx" ON "PromotionOutcome"("artEventId");

CREATE TABLE IF NOT EXISTS "PromotionOutcomeHistory" (
  "id" TEXT NOT NULL,
  "outcomeId" TEXT NOT NULL,
  "previousStage" TEXT,
  "stage" TEXT NOT NULL,
  "confirmed" BOOLEAN NOT NULL DEFAULT false,
  "occurredAt" TIMESTAMP(3) NOT NULL,
  "summary" TEXT,
  "evidence" TEXT NOT NULL,
  "provenance" TEXT NOT NULL DEFAULT 'OPERATOR_RECORDED',
  "recordedBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PromotionOutcomeHistory_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PromotionOutcomeHistory_outcomeId_createdAt_idx" ON "PromotionOutcomeHistory"("outcomeId", "createdAt");

CREATE TABLE IF NOT EXISTS "PromotionInterest" (
  "id" TEXT NOT NULL,
  "enrollmentId" TEXT NOT NULL,
  "galleryTargetId" TEXT NOT NULL,
  "replyId" TEXT,
  "outcomeId" TEXT,
  "artworkId" TEXT,
  "seriesId" TEXT,
  "kind" TEXT NOT NULL,
  "referenceId" TEXT NOT NULL,
  "parentKey" TEXT NOT NULL,
  "recordedBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PromotionInterest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PromotionInterest_enrollmentId_idx" ON "PromotionInterest"("enrollmentId");
CREATE INDEX IF NOT EXISTS "PromotionInterest_galleryTargetId_idx" ON "PromotionInterest"("galleryTargetId");
CREATE INDEX IF NOT EXISTS "PromotionInterest_replyId_idx" ON "PromotionInterest"("replyId");
CREATE INDEX IF NOT EXISTS "PromotionInterest_outcomeId_idx" ON "PromotionInterest"("outcomeId");
CREATE INDEX IF NOT EXISTS "PromotionInterest_artworkId_idx" ON "PromotionInterest"("artworkId");
CREATE INDEX IF NOT EXISTS "PromotionInterest_seriesId_idx" ON "PromotionInterest"("seriesId");
CREATE UNIQUE INDEX IF NOT EXISTS "PromotionInterest_parentKey_kind_referenceId_key" ON "PromotionInterest"("parentKey", "kind", "referenceId");

DO $$ BEGIN
  ALTER TABLE "PromotionReply" ADD CONSTRAINT "PromotionReply_enrollmentId_fkey"
    FOREIGN KEY ("enrollmentId") REFERENCES "PromotionEnrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionReply" ADD CONSTRAINT "PromotionReply_artistProfileId_fkey"
    FOREIGN KEY ("artistProfileId") REFERENCES "ArtistProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionReply" ADD CONSTRAINT "PromotionReply_artistEntityId_fkey"
    FOREIGN KEY ("artistEntityId") REFERENCES "ArtistEntity"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionReply" ADD CONSTRAINT "PromotionReply_galleryTargetId_fkey"
    FOREIGN KEY ("galleryTargetId") REFERENCES "PromotionGalleryTarget"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionReply" ADD CONSTRAINT "PromotionReply_contactEventId_fkey"
    FOREIGN KEY ("contactEventId") REFERENCES "PromotionContactEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionReply" ADD CONSTRAINT "PromotionReply_galleryProfileId_fkey"
    FOREIGN KEY ("galleryProfileId") REFERENCES "GalleryProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionReply" ADD CONSTRAINT "PromotionReply_spaceId_fkey"
    FOREIGN KEY ("spaceId") REFERENCES "Space"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionNoReply" ADD CONSTRAINT "PromotionNoReply_enrollmentId_fkey"
    FOREIGN KEY ("enrollmentId") REFERENCES "PromotionEnrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionNoReply" ADD CONSTRAINT "PromotionNoReply_artistProfileId_fkey"
    FOREIGN KEY ("artistProfileId") REFERENCES "ArtistProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionNoReply" ADD CONSTRAINT "PromotionNoReply_artistEntityId_fkey"
    FOREIGN KEY ("artistEntityId") REFERENCES "ArtistEntity"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionNoReply" ADD CONSTRAINT "PromotionNoReply_galleryTargetId_fkey"
    FOREIGN KEY ("galleryTargetId") REFERENCES "PromotionGalleryTarget"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionNoReply" ADD CONSTRAINT "PromotionNoReply_contactEventId_fkey"
    FOREIGN KEY ("contactEventId") REFERENCES "PromotionContactEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionNoReply" ADD CONSTRAINT "PromotionNoReply_galleryProfileId_fkey"
    FOREIGN KEY ("galleryProfileId") REFERENCES "GalleryProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionNoReply" ADD CONSTRAINT "PromotionNoReply_spaceId_fkey"
    FOREIGN KEY ("spaceId") REFERENCES "Space"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionOutcome" ADD CONSTRAINT "PromotionOutcome_enrollmentId_fkey"
    FOREIGN KEY ("enrollmentId") REFERENCES "PromotionEnrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionOutcome" ADD CONSTRAINT "PromotionOutcome_artistProfileId_fkey"
    FOREIGN KEY ("artistProfileId") REFERENCES "ArtistProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionOutcome" ADD CONSTRAINT "PromotionOutcome_artistEntityId_fkey"
    FOREIGN KEY ("artistEntityId") REFERENCES "ArtistEntity"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionOutcome" ADD CONSTRAINT "PromotionOutcome_galleryTargetId_fkey"
    FOREIGN KEY ("galleryTargetId") REFERENCES "PromotionGalleryTarget"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionOutcome" ADD CONSTRAINT "PromotionOutcome_contactEventId_fkey"
    FOREIGN KEY ("contactEventId") REFERENCES "PromotionContactEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionOutcome" ADD CONSTRAINT "PromotionOutcome_galleryProfileId_fkey"
    FOREIGN KEY ("galleryProfileId") REFERENCES "GalleryProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionOutcome" ADD CONSTRAINT "PromotionOutcome_spaceId_fkey"
    FOREIGN KEY ("spaceId") REFERENCES "Space"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionOutcome" ADD CONSTRAINT "PromotionOutcome_replyId_fkey"
    FOREIGN KEY ("replyId") REFERENCES "PromotionReply"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionOutcome" ADD CONSTRAINT "PromotionOutcome_exhibitionId_fkey"
    FOREIGN KEY ("exhibitionId") REFERENCES "Exhibition"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionOutcome" ADD CONSTRAINT "PromotionOutcome_artEventId_fkey"
    FOREIGN KEY ("artEventId") REFERENCES "ArtEvent"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionOutcomeHistory" ADD CONSTRAINT "PromotionOutcomeHistory_outcomeId_fkey"
    FOREIGN KEY ("outcomeId") REFERENCES "PromotionOutcome"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionInterest" ADD CONSTRAINT "PromotionInterest_enrollmentId_fkey"
    FOREIGN KEY ("enrollmentId") REFERENCES "PromotionEnrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionInterest" ADD CONSTRAINT "PromotionInterest_galleryTargetId_fkey"
    FOREIGN KEY ("galleryTargetId") REFERENCES "PromotionGalleryTarget"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionInterest" ADD CONSTRAINT "PromotionInterest_replyId_fkey"
    FOREIGN KEY ("replyId") REFERENCES "PromotionReply"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionInterest" ADD CONSTRAINT "PromotionInterest_outcomeId_fkey"
    FOREIGN KEY ("outcomeId") REFERENCES "PromotionOutcome"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionInterest" ADD CONSTRAINT "PromotionInterest_artworkId_fkey"
    FOREIGN KEY ("artworkId") REFERENCES "Artwork"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionInterest" ADD CONSTRAINT "PromotionInterest_seriesId_fkey"
    FOREIGN KEY ("seriesId") REFERENCES "ArtworkSeries"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionReply" ADD CONSTRAINT "PromotionReply_status_check"
    CHECK ("status" IN ('INTERESTED', 'MORE_INFORMATION_REQUESTED', 'MEETING_REQUESTED', 'NOT_INTERESTED', 'OTHER'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionInterest" ADD CONSTRAINT "PromotionInterest_parent_check"
    CHECK (("replyId" IS NOT NULL AND "outcomeId" IS NULL) OR ("replyId" IS NULL AND "outcomeId" IS NOT NULL));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
