-- Request-key columns for community posts and comments.
-- Run this file by hand in the isolated preview database before the branch
-- that reads these columns is deployed. Do not run it from application code,
-- and do not run it on production until that migration is approved separately.
--
-- Existing comments, posts, and accounts stay. The column is nullable.
-- PostgreSQL unique indexes treat NULL as distinct, so rows that have no key
-- do not collide with each other. Only a repeated non-null key for the same
-- author is rejected.
--
-- Re-run: column and index statements use IF NOT EXISTS. If index creation
-- fails, no row is deleted. Fix the reported duplicate keys, then run this
-- file again. The duplicate check ignores NULL keys.

ALTER TABLE "CommunityComment" ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT;
ALTER TABLE "CommunityPost" ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "CommunityComment"
    WHERE "idempotencyKey" IS NOT NULL
    GROUP BY "authorId", "idempotencyKey"
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'duplicate community comment idempotency keys';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "CommunityPost"
    WHERE "idempotencyKey" IS NOT NULL
    GROUP BY "authorId", "idempotencyKey"
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'duplicate community post idempotency keys';
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "CommunityComment_authorId_idempotencyKey_key"
  ON "CommunityComment" ("authorId", "idempotencyKey");

CREATE UNIQUE INDEX IF NOT EXISTS "CommunityPost_authorId_idempotencyKey_key"
  ON "CommunityPost" ("authorId", "idempotencyKey");
