// Adds list numbers and view counts. Existing posts stay; numbers are filled in
// from oldest to newest inside each board and are never reused.
export const COMMUNITY_BOARD_LIST_SQL = [
  `ALTER TABLE "CommunityTopic" ADD COLUMN IF NOT EXISTS "room" TEXT NOT NULL DEFAULT 'topic'`,
  `ALTER TABLE "CommunityPost" ADD COLUMN IF NOT EXISTS "boardNumber" INTEGER`,
  `ALTER TABLE "CommunityPost" ADD COLUMN IF NOT EXISTS "viewCount" INTEGER NOT NULL DEFAULT 0`,
  `UPDATE "CommunityPost" AS post
   SET "boardId" = board.id
   FROM "CommunityBoard" AS board
   WHERE post."boardId" IS NULL
     AND post."topicId" IS NOT NULL
     AND board."topicId" = post."topicId"`,
  `WITH ranked AS (
     SELECT post.id,
            post."boardId",
            ROW_NUMBER() OVER (PARTITION BY post."boardId" ORDER BY post."createdAt" ASC, post.id ASC) AS n
     FROM "CommunityPost" AS post
     WHERE post."boardId" IS NOT NULL AND post."boardNumber" IS NULL
   ),
   bases AS (
     SELECT "boardId", COALESCE(MAX("boardNumber"), 0) AS base
     FROM "CommunityPost"
     WHERE "boardId" IS NOT NULL
     GROUP BY "boardId"
   )
   UPDATE "CommunityPost" AS post
   SET "boardNumber" = bases.base + ranked.n
   FROM ranked
   JOIN bases ON bases."boardId" = ranked."boardId"
   WHERE post.id = ranked.id
     AND post."boardNumber" IS NULL`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "CommunityPost_boardId_boardNumber_key" ON "CommunityPost" ("boardId", "boardNumber")`,
] as const;
