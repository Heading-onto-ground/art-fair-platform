-- Reading-room columns on an existing topic.
-- Run after prisma/sql/add-community-topics-v8.sql.
-- Cover image, the reading period, and the participation note are already in that earlier file.
-- Safe to run more than once. Existing topics stay in the topic room.
-- bookAuthor is nullable, so current rows remain valid.
-- Does not delete posts, comments, accounts, or request keys.

ALTER TABLE "CommunityTopic" ADD COLUMN IF NOT EXISTS "room" TEXT NOT NULL DEFAULT 'topic';
ALTER TABLE "CommunityTopic" ADD COLUMN IF NOT EXISTS "bookAuthor" TEXT;
