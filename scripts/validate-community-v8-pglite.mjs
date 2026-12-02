import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
await db.exec(`
  CREATE TABLE "Artwork" (id TEXT PRIMARY KEY);
  CREATE TABLE "CommunityPost" (
    id TEXT PRIMARY KEY,
    "authorId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "authorRole" TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'general',
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    "imageUrl" TEXT,
    pinned BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE "CommunityComment" (
    id TEXT PRIMARY KEY,
    "postId" TEXT NOT NULL REFERENCES "CommunityPost"(id) ON DELETE CASCADE,
    "authorId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "authorRole" TEXT NOT NULL,
    content TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  INSERT INTO "Artwork" (id) VALUES ('work-kept');
`);

const sql = fs.readFileSync(new URL("../prisma/sql/add-community-topics-v8.sql", import.meta.url), "utf8");
await db.exec(sql);

const tables = await db.query(`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`);
const names = tables.rows.map((row) => row.tablename);
if (names.includes("CommunityParticipation")) throw new Error("participation table was created");
for (const required of ["CommunityTopic", "CommunityArtworkSubmission", "CommunityReport", "CommunityTopicView"]) {
  if (!names.includes(required)) throw new Error(`missing ${required}`);
}

await db.exec(`
  INSERT INTO "CommunityTopic" (id, slug, title, description, question, "startsAt", status, visibility)
  VALUES ('topic-1', 'project-001', 'Absence', 'Draft only', 'When?', '2026-06-01', 'DRAFT', 'ARTISTS'),
         ('topic-2', 'project-002', 'Boundary', 'Overlaps', 'Where?', '2026-06-05', 'DRAFT', 'ARTISTS');
  INSERT INTO "CommunityPost" (id, "topicId", "authorId", "authorName", "authorRole", title, content, kind)
  VALUES ('post-1', 'topic-1', 'user-1', 'Artist', 'artist', 'Note', 'Thought', 'DISCUSSION');
  INSERT INTO "CommunityComment" (id, "postId", "authorId", "authorName", "authorRole", content)
  VALUES ('comment-1', 'post-1', 'user-2', 'Artist B', 'artist', 'Reply target');
  INSERT INTO "CommunityComment" (id, "postId", "parentId", "authorId", "authorName", "authorRole", content)
  VALUES ('comment-2', 'post-1', 'comment-1', 'user-1', 'Artist', 'artist', 'One level reply');
  INSERT INTO "CommunityArtworkSubmission" (id, "topicId", "artworkId", "artistUserId", interpretation, "publicConsent")
  VALUES ('sub-1', 'topic-1', 'work-kept', 'user-1', 'A reading', false);
  INSERT INTO "CommunityReport" (id, "reporterId", "targetType", "targetId", reason)
  VALUES ('report-1', 'user-2', 'post', 'post-1', 'spam');
`);

let duplicate = false;
try {
  await db.exec(`
    INSERT INTO "CommunityArtworkSubmission" (id, "topicId", "artworkId", "artistUserId", interpretation)
    VALUES ('sub-2', 'topic-1', 'work-kept', 'user-1', 'Again')
  `);
} catch (error) {
  duplicate = String(error.message || error).includes("unique") || String(error.code || "") === "23505";
}
if (!duplicate) throw new Error("duplicate submission was allowed");

await db.exec(`UPDATE "CommunityTopic" SET status = 'ARCHIVED' WHERE id = 'topic-1'`);
const preserved = await db.query(`
  SELECT p.id AS post_id, a.id AS artwork_id
  FROM "CommunityPost" p, "Artwork" a
  WHERE p.id = 'post-1' AND a.id = 'work-kept'
`);
if (preserved.rows.length !== 1) throw new Error("archive or artwork row was lost");
console.log("ISOLATED_DB_VALIDATION=pass");
await db.close();
