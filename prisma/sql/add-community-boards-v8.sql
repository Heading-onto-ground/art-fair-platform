-- Hierarchical community boards. Additive. Do not run on production without a separate approval.
-- Safe to run more than once. Does not remove posts, comments, topics, or submissions.
-- New columns are nullable, so the previous application can keep reading and writing.
-- If the new application is rolled back, redeploy the previous build and leave these tables in place.

CREATE TABLE IF NOT EXISTS "CommunityBoard" (
    "id" TEXT NOT NULL,
    "parentId" TEXT,
    "topicId" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "boardType" TEXT NOT NULL,
    "visibility" TEXT NOT NULL DEFAULT 'PUBLIC',
    "writePolicy" TEXT NOT NULL DEFAULT 'ARTISTS',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CommunityBoard_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CommunityBoard_topicId_key" ON "CommunityBoard"("topicId");
CREATE INDEX IF NOT EXISTS "CommunityBoard_parentId_sortOrder_idx" ON "CommunityBoard"("parentId", "sortOrder");
CREATE INDEX IF NOT EXISTS "CommunityBoard_status_idx" ON "CommunityBoard"("status");

ALTER TABLE "CommunityPost" ADD COLUMN IF NOT EXISTS "boardId" TEXT;
CREATE INDEX IF NOT EXISTS "CommunityPost_boardId_createdAt_idx" ON "CommunityPost"("boardId", "createdAt");

DO $$ BEGIN
  ALTER TABLE "CommunityBoard"
    ADD CONSTRAINT "CommunityBoard_parentId_fkey"
    FOREIGN KEY ("parentId") REFERENCES "CommunityBoard"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "CommunityBoard"
    ADD CONSTRAINT "CommunityBoard_topicId_fkey"
    FOREIGN KEY ("topicId") REFERENCES "CommunityTopic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "CommunityPost"
    ADD CONSTRAINT "CommunityPost_boardId_fkey"
    FOREIGN KEY ("boardId") REFERENCES "CommunityBoard"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
