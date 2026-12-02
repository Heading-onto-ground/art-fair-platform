import fs from "node:fs";
import pg from "pg";

const connectionString = process.env.COMMUNITY_TEST_DATABASE_URL || "";
if (!connectionString) {
  console.error("COMMUNITY_TEST_DATABASE_URL is required");
  process.exit(1);
}
const url = new URL(connectionString);
if (!["localhost", "127.0.0.1"].includes(url.hostname)) {
  console.error("refusing non-local database");
  process.exit(1);
}
if (!url.pathname.includes("community_v8_test")) {
  console.error("database name must include community_v8_test");
  process.exit(1);
}

const client = new pg.Client({ connectionString });
await client.connect();

try {
  await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await client.query(`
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
  `);
  await client.query(`INSERT INTO "Artwork" (id) VALUES ('work-kept')`);
  const sql = fs.readFileSync(new URL("../prisma/sql/add-community-topics-v8.sql", import.meta.url), "utf8");
  await client.query(sql);

  const tables = await client.query(`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`);
  const names = tables.rows.map((row) => row.tablename);
  if (names.includes("CommunityParticipation")) throw new Error("participation table was created");
  for (const required of ["CommunityTopic", "CommunityArtworkSubmission", "CommunityReport", "CommunityTopicView"]) {
    if (!names.includes(required)) throw new Error(`missing ${required}`);
  }

  await client.query(`
    INSERT INTO "CommunityTopic" (id, slug, title, description, question, "startsAt", status, visibility)
    VALUES ('topic-1', 'project-001', 'Absence', 'Draft only', 'When?', '2026-06-01', 'DRAFT', 'ARTISTS'),
           ('topic-2', 'project-002', 'Boundary', 'Overlaps', 'Where?', '2026-06-05', 'DRAFT', 'ARTISTS')
  `);
  await client.query(`
    INSERT INTO "CommunityPost" (id, "topicId", "authorId", "authorName", "authorRole", title, content, kind)
    VALUES ('post-1', 'topic-1', 'user-1', 'Artist', 'artist', 'Note', 'Thought', 'DISCUSSION')
  `);
  await client.query(`
    INSERT INTO "CommunityComment" (id, "postId", "authorId", "authorName", "authorRole", content)
    VALUES ('comment-1', 'post-1', 'user-2', 'Artist B', 'artist', 'Reply target')
  `);
  await client.query(`
    INSERT INTO "CommunityComment" (id, "postId", "parentId", "authorId", "authorName", "authorRole", content)
    VALUES ('comment-2', 'post-1', 'comment-1', 'user-1', 'Artist', 'artist', 'One level reply')
  `);
  await client.query(`
    INSERT INTO "CommunityArtworkSubmission" (id, "topicId", "artworkId", "artistUserId", interpretation, "publicConsent")
    VALUES ('sub-1', 'topic-1', 'work-kept', 'user-1', 'A reading', false)
  `);
  await client.query(`
    INSERT INTO "CommunityReport" (id, "reporterId", "targetType", "targetId", reason)
    VALUES ('report-1', 'user-2', 'post', 'post-1', 'spam')
  `);
  let duplicate = false;
  try {
    await client.query(`
      INSERT INTO "CommunityArtworkSubmission" (id, "topicId", "artworkId", "artistUserId", interpretation)
      VALUES ('sub-2', 'topic-1', 'work-kept', 'user-1', 'Again')
    `);
  } catch (error) {
    duplicate = error.code === "23505";
  }
  if (!duplicate) throw new Error("duplicate submission was allowed");

  await client.query(`UPDATE "CommunityTopic" SET status = 'ARCHIVED' WHERE id = 'topic-1'`);
  const preserved = await client.query(`
    SELECT p.id AS post_id, a.id AS artwork_id
    FROM "CommunityPost" p, "Artwork" a
    WHERE p.id = 'post-1' AND a.id = 'work-kept'
  `);
  if (preserved.rowCount !== 1) throw new Error("archive or artwork row was lost");
  console.log("ISOLATED_DB_VALIDATION=pass");
} finally {
  await client.end();
}
