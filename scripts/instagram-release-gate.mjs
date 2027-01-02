/**
 * Runs the Instagram migration on the isolated Neon test database.
 * Refuses production. Does not call Graph. Does not drop Instagram tables.
 */
import { readFileSync } from "fs";
import { resolve } from "path";
import pg from "pg";

function databaseUrl() {
  const raw = process.env.INSTAGRAM_ISOLATED_DB_URL || "";
  const expected = process.env.INSTAGRAM_ISOLATED_DB_HOST || "";
  const url = new URL(raw);
  const name = url.hostname.toLowerCase();
  if (
    !expected ||
    name.replace("-pooler", "").split(".")[0] !== expected ||
    !name.endsWith(".neon.tech") ||
    url.pathname !== "/v8_preview" ||
    name.includes("vvdx") ||
    name.includes("ep-delicate-heart-bio6k475")
  ) {
    throw new Error("refusing_non_isolated_database");
  }
  return raw;
}

function redact(error) {
  return String(error instanceof Error ? error.message : error).replace(/postgres(?:ql)?:\/\/\S+/gi, "[database]");
}

async function fingerprint(db) {
  const counts = await db.query(`
    SELECT
      (SELECT count(*)::int FROM "ArtistProfile") AS artists,
      (SELECT count(*)::int FROM "Artwork") AS artworks,
      (SELECT count(*)::int FROM "User") AS users,
      (SELECT md5(COALESCE(string_agg(id, ',' ORDER BY id), '')) FROM "ArtistProfile") AS artist_ids,
      (SELECT md5(COALESCE(string_agg(id, ',' ORDER BY id), '')) FROM "Artwork") AS artwork_ids
  `);
  const instagram = await db.query(`
    SELECT to_regclass('public."InstagramMedia"') AS media
  `);
  let media = { rows: 0, published: 0, private: 0, connections: 0, duplicate_ids: 0 };
  if (instagram.rows[0].media) {
    const rows = await db.query(`
      SELECT
        (SELECT count(*)::int FROM "InstagramMedia") AS rows,
        (SELECT count(*)::int FROM "InstagramMedia" WHERE status = 'PUBLISHED' AND "consentedAt" IS NOT NULL) AS published,
        (SELECT count(*)::int FROM "InstagramMedia" WHERE NOT (status = 'PUBLISHED' AND "consentedAt" IS NOT NULL)) AS private,
        (SELECT count(*)::int FROM "InstagramConnection") AS connections,
        (SELECT count(*)::int FROM (
          SELECT "connectionId", "externalMediaId" FROM "InstagramMedia"
          GROUP BY 1, 2 HAVING count(*) > 1
        ) d) AS duplicate_ids
    `);
    media = rows.rows[0];
  }
  return { ...counts.rows[0], instagram: media };
}

async function main() {
  const url = databaseUrl();
  const sql = readFileSync(resolve("prisma/sql/add-instagram-sync.sql"), "utf8");
  if (/DROP\s+TABLE/i.test(sql)) throw new Error("migration_contains_drop");
  const db = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
  await db.connect();
  try {
    const before = await fingerprint(db);
    await db.query("CREATE SCHEMA IF NOT EXISTS rc_gate_backup");
    await db.query('DROP TABLE IF EXISTS rc_gate_backup.artist_profile');
    await db.query('DROP TABLE IF EXISTS rc_gate_backup.artwork');
    await db.query('CREATE TABLE rc_gate_backup.artist_profile AS SELECT id, "artistId", name FROM "ArtistProfile"');
    await db.query('CREATE TABLE rc_gate_backup.artwork AS SELECT id, "artistId", title FROM "Artwork"');
    await db.query(sql);
    await db.query(sql);
    const after = await fingerprint(db);
    const indexes = await db.query(`
      SELECT indexname FROM pg_indexes
      WHERE schemaname = 'public'
        AND tablename IN ('InstagramConnection','InstagramMedia','InstagramDeletionRequest','InstagramApiUsage')
      ORDER BY indexname
    `);
    const publicRows = await db.query(`
      SELECT m."externalMediaId" AS id, m.status, m.hashtags, c."igUsername" AS username, c.status AS connection
      FROM "InstagramMedia" m
      JOIN "InstagramConnection" c ON c.id = m."connectionId"
      WHERE c.status = 'ACTIVE' AND m.status = 'PUBLISHED' AND m.moderation = 'OK'
        AND m."consentedAt" IS NOT NULL AND m."publishReason" IS NOT NULL
      ORDER BY m."publishedAt" DESC
    `);
    const hidden = await db.query(`
      SELECT count(*)::int AS n FROM "InstagramMedia" m
      WHERE NOT (m.status = 'PUBLISHED' AND m."consentedAt" IS NOT NULL AND m."publishReason" IS NOT NULL)
    `);
    await db.query("BEGIN");
    await db.query("CREATE TEMP TABLE rc_gate_scratch (id text)");
    await db.query("INSERT INTO rc_gate_scratch VALUES ('rollback')");
    await db.query("ROLLBACK");
    const scratch = await db.query(`SELECT to_regclass('rc_gate_scratch') AS name`);
    await db.query("CREATE SCHEMA IF NOT EXISTS rc_gate_restore");
    await db.query("DROP TABLE IF EXISTS rc_gate_restore.artist_profile");
    await db.query("CREATE TABLE rc_gate_restore.artist_profile AS SELECT * FROM rc_gate_backup.artist_profile");
    const restored = await db.query(`
      SELECT
        (SELECT count(*)::int FROM rc_gate_restore.artist_profile) AS restored_artists,
        (SELECT count(*)::int FROM rc_gate_backup.artist_profile) AS backup_artists,
        (SELECT count(*)::int FROM "ArtistProfile") AS live_artists
    `);
    await db.query("DROP SCHEMA rc_gate_restore CASCADE");
    await db.query("DROP SCHEMA rc_gate_backup CASCADE");
    const sameCore = before.artists === after.artists && before.artworks === after.artworks && before.users === after.users
      && before.artist_ids === after.artist_ids && before.artwork_ids === after.artwork_ids;
    console.log(JSON.stringify({
      database: "isolated_neon",
      migrationRuns: 2,
      dropInMigration: false,
      sameCore,
      before: { artists: before.artists, artworks: before.artworks, users: before.users, instagram: before.instagram },
      after: { artists: after.artists, artworks: after.artworks, users: after.users, instagram: after.instagram },
      indexes: indexes.rows.map((row) => row.indexname),
      publicIds: publicRows.rows.map((row) => row.id),
      publicHashtags: publicRows.rows.map((row) => row.hashtags),
      hiddenFromPublicQuery: hidden.rows[0].n,
      scratchRolledBack: scratch.rows[0].name === null,
      restore: restored.rows[0],
    }));
  } finally {
    await db.end();
  }
}

main().catch((error) => {
  console.error(redact(error));
  process.exit(1);
});
