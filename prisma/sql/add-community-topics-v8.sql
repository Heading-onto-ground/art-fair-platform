-- V8 artist community topics.
-- Additive only. Do not run against the production database without a separate approval.
-- Safe to run more than once on a database that already has CommunityPost and CommunityComment.
-- Does not create a participation / join-request table.
-- Does not remove existing member, artwork, or board rows.
-- New columns have defaults or are nullable, so the previous application can keep reading and writing.
-- If the new application must be rolled back, redeploy the previous build and leave these tables in place.
-- Restoring an older full-database dump is only for a failed migration, because it would discard signups and posts made after the dump.

ALTER TABLE "CommunityPost" ADD COLUMN IF NOT EXISTS "topicId" TEXT;
ALTER TABLE "CommunityPost" ADD COLUMN IF NOT EXISTS "kind" TEXT NOT NULL DEFAULT 'DISCUSSION';
ALTER TABLE "CommunityPost" ADD COLUMN IF NOT EXISTS "hidden" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS "CommunityPost_topicId_createdAt_idx" ON "CommunityPost"("topicId", "createdAt");

ALTER TABLE "CommunityComment" ADD COLUMN IF NOT EXISTS "parentId" TEXT;
ALTER TABLE "CommunityComment" ADD COLUMN IF NOT EXISTS "hidden" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "CommunityComment" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
CREATE INDEX IF NOT EXISTS "CommunityComment_parentId_idx" ON "CommunityComment"("parentId");

CREATE TABLE IF NOT EXISTS "CommunityTopic" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "coverImage" TEXT,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "discussionEndsAt" TIMESTAMP(3),
    "submissionOpensAt" TIMESTAMP(3),
    "submissionDeadline" TIMESTAMP(3),
    "participationNote" TEXT,
    "allowedMedia" TEXT,
    "visibility" TEXT NOT NULL DEFAULT 'ARTISTS',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "createdByEmail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CommunityTopic_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CommunityTopic_slug_key" ON "CommunityTopic"("slug");
CREATE INDEX IF NOT EXISTS "CommunityTopic_status_idx" ON "CommunityTopic"("status");
CREATE INDEX IF NOT EXISTS "CommunityTopic_startsAt_idx" ON "CommunityTopic"("startsAt");

CREATE TABLE IF NOT EXISTS "CommunityArtworkSubmission" (
    "id" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    "artworkId" TEXT NOT NULL,
    "artistUserId" TEXT NOT NULL,
    "interpretation" TEXT NOT NULL,
    "year" INTEGER,
    "dimensions" TEXT,
    "publicConsent" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CommunityArtworkSubmission_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CommunityArtworkSubmission_topicId_artworkId_key" ON "CommunityArtworkSubmission"("topicId", "artworkId");
CREATE INDEX IF NOT EXISTS "CommunityArtworkSubmission_topicId_idx" ON "CommunityArtworkSubmission"("topicId");
CREATE INDEX IF NOT EXISTS "CommunityArtworkSubmission_artistUserId_idx" ON "CommunityArtworkSubmission"("artistUserId");

CREATE TABLE IF NOT EXISTS "CommunityReport" (
    "id" TEXT NOT NULL,
    "reporterId" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "detail" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "adminNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    CONSTRAINT "CommunityReport_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CommunityReport_status_idx" ON "CommunityReport"("status");
CREATE INDEX IF NOT EXISTS "CommunityReport_targetType_targetId_idx" ON "CommunityReport"("targetType", "targetId");

CREATE TABLE IF NOT EXISTS "CommunityTopicView" (
    "id" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "viewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CommunityTopicView_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CommunityTopicView_topicId_userId_viewedAt_idx" ON "CommunityTopicView"("topicId", "userId", "viewedAt");

DO $$ BEGIN
  ALTER TABLE "CommunityPost"
    ADD CONSTRAINT "CommunityPost_topicId_fkey"
    FOREIGN KEY ("topicId") REFERENCES "CommunityTopic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "CommunityComment"
    ADD CONSTRAINT "CommunityComment_parentId_fkey"
    FOREIGN KEY ("parentId") REFERENCES "CommunityComment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "CommunityArtworkSubmission"
    ADD CONSTRAINT "CommunityArtworkSubmission_topicId_fkey"
    FOREIGN KEY ("topicId") REFERENCES "CommunityTopic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "CommunityArtworkSubmission"
    ADD CONSTRAINT "CommunityArtworkSubmission_artworkId_fkey"
    FOREIGN KEY ("artworkId") REFERENCES "Artwork"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "CommunityTopicView"
    ADD CONSTRAINT "CommunityTopicView_topicId_fkey"
    FOREIGN KEY ("topicId") REFERENCES "CommunityTopic"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
