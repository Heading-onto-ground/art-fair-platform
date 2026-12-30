-- Additive Artist Promotion Desk tables for Phase 3.
-- Apply only to an isolated preview database after a verified backup.
-- Do not apply to production without a separate approval.
-- Safe to retry: tables, indexes, and foreign keys are created only when missing.
-- Does not send mail or Instagram messages and does not alter outreach cron tables.

CREATE TABLE IF NOT EXISTS "PromotionContactDraft" (
  "id" TEXT NOT NULL,
  "enrollmentId" TEXT NOT NULL,
  "galleryTargetId" TEXT NOT NULL,
  "artworkId" TEXT,
  "introductionReason" TEXT,
  "fitRationale" TEXT,
  "channel" TEXT NOT NULL,
  "recipient" TEXT,
  "language" TEXT NOT NULL DEFAULT 'en',
  "subject" TEXT,
  "body" TEXT NOT NULL,
  "portfolioUrl" TEXT,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "reviewedBy" TEXT,
  "approvedAt" TIMESTAMP(3),
  "rejectedReason" TEXT,
  "artistConsentConfirmed" BOOLEAN NOT NULL DEFAULT false,
  "consentScopeNote" TEXT,
  "approvedFingerprint" TEXT,
  "version" INTEGER NOT NULL DEFAULT 1,
  "provenance" TEXT NOT NULL DEFAULT 'OPERATOR_RECORDED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PromotionContactDraft_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PromotionContactDraft_enrollmentId_status_idx"
  ON "PromotionContactDraft"("enrollmentId", "status");
CREATE INDEX IF NOT EXISTS "PromotionContactDraft_galleryTargetId_idx"
  ON "PromotionContactDraft"("galleryTargetId");
CREATE INDEX IF NOT EXISTS "PromotionContactDraft_artworkId_idx"
  ON "PromotionContactDraft"("artworkId");

DO $$ BEGIN
  ALTER TABLE "PromotionContactDraft"
    ADD CONSTRAINT "PromotionContactDraft_enrollmentId_fkey"
    FOREIGN KEY ("enrollmentId") REFERENCES "PromotionEnrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionContactDraft"
    ADD CONSTRAINT "PromotionContactDraft_galleryTargetId_fkey"
    FOREIGN KEY ("galleryTargetId") REFERENCES "PromotionGalleryTarget"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionContactDraft"
    ADD CONSTRAINT "PromotionContactDraft_artworkId_fkey"
    FOREIGN KEY ("artworkId") REFERENCES "Artwork"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "PromotionContactEvent" (
  "id" TEXT NOT NULL,
  "enrollmentId" TEXT NOT NULL,
  "draftId" TEXT NOT NULL,
  "galleryTargetId" TEXT NOT NULL,
  "artworkId" TEXT,
  "draftVersion" INTEGER NOT NULL,
  "channel" TEXT NOT NULL,
  "recipient" TEXT NOT NULL,
  "sentAt" TIMESTAMP(3) NOT NULL,
  "operatorEmail" TEXT NOT NULL,
  "result" TEXT NOT NULL,
  "followUpAt" TIMESTAMP(3),
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PromotionContactEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PromotionContactEvent_draftId_draftVersion_result_key"
  ON "PromotionContactEvent"("draftId", "draftVersion", "result");
CREATE INDEX IF NOT EXISTS "PromotionContactEvent_enrollmentId_sentAt_idx"
  ON "PromotionContactEvent"("enrollmentId", "sentAt");
CREATE INDEX IF NOT EXISTS "PromotionContactEvent_galleryTargetId_sentAt_idx"
  ON "PromotionContactEvent"("galleryTargetId", "sentAt");
CREATE INDEX IF NOT EXISTS "PromotionContactEvent_artworkId_idx"
  ON "PromotionContactEvent"("artworkId");

DO $$ BEGIN
  ALTER TABLE "PromotionContactEvent"
    ADD CONSTRAINT "PromotionContactEvent_enrollmentId_fkey"
    FOREIGN KEY ("enrollmentId") REFERENCES "PromotionEnrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionContactEvent"
    ADD CONSTRAINT "PromotionContactEvent_draftId_fkey"
    FOREIGN KEY ("draftId") REFERENCES "PromotionContactDraft"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionContactEvent"
    ADD CONSTRAINT "PromotionContactEvent_galleryTargetId_fkey"
    FOREIGN KEY ("galleryTargetId") REFERENCES "PromotionGalleryTarget"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PromotionContactEvent"
    ADD CONSTRAINT "PromotionContactEvent_artworkId_fkey"
    FOREIGN KEY ("artworkId") REFERENCES "Artwork"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
