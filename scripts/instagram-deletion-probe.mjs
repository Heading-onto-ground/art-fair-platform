/**
 * Proves Meta-sourced rows can be deleted on the isolated database.
 * The probe runs inside a transaction that is always rolled back.
 * It does not call Graph and does not change the 1wh13 connection.
 */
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

async function counts(db) {
  const row = await db.query(`
    SELECT
      (SELECT count(*)::int FROM "InstagramConnection") AS connections,
      (SELECT count(*)::int FROM "InstagramMedia") AS media,
      (SELECT count(*)::int FROM "InstagramConnection" WHERE "igUsername" = '1wh13') AS kept_connections,
      (SELECT count(*)::int FROM "InstagramMedia" m
        JOIN "InstagramConnection" c ON c.id = m."connectionId"
        WHERE c."igUsername" = '1wh13') AS kept_media
  `);
  return row.rows[0];
}

async function main() {
  const db = new pg.Client({ connectionString: databaseUrl(), ssl: { rejectUnauthorized: false } });
  await db.connect();
  try {
    const before = await counts(db);
    await db.query("BEGIN");
    const user = await db.query(
      `INSERT INTO "User" (id, email, role, "passwordHash")
       VALUES ('probe_del_user', 'probe-delete@example.invalid', 'artist', 'not-a-login')
       RETURNING id`,
    );
    const artist = await db.query(
      `INSERT INTO "ArtistProfile" (id, "userId", "artistId", name, "startedYear", genre, "updatedAt")
       VALUES ('probe_del_artist', $1, 'probe-delete', 'Probe', 2024, 'test', NOW())
       RETURNING id`,
      [user.rows[0].id],
    );
    const conn = await db.query(
      `INSERT INTO "InstagramConnection"
        (id, "artistProfileId", "igUserId", "igUsername", "accountType", status, "tokenCipher")
       VALUES ('probe_del_conn', $1, 'probe-ig-user', 'probe_delete', 'Media_Creator', 'ACTIVE', 'probe-token')
       RETURNING id`,
      [artist.rows[0].id],
    );
    await db.query(
      `INSERT INTO "InstagramMedia"
        (id, "connectionId", "artistProfileId", "externalMediaId", permalink, "publishedAt", "mediaType", caption, "lastSyncedAt")
       VALUES ('probe_del_media', $1, $2, 'probe-media', 'https://www.instagram.com/p/probe/', NOW(), 'IMAGE', 'probe caption', NOW())`,
      [conn.rows[0].id, artist.rows[0].id],
    );
    await db.query(`DELETE FROM "InstagramApiUsage" WHERE "connectionId" = $1`, [conn.rows[0].id]);
    await db.query(`DELETE FROM "InstagramConnection" WHERE id = $1`, [conn.rows[0].id]);
    const gone = await db.query(
      `SELECT
        (SELECT count(*)::int FROM "InstagramConnection" WHERE id = 'probe_del_conn') AS connections,
        (SELECT count(*)::int FROM "InstagramMedia" WHERE id = 'probe_del_media') AS media,
        (SELECT count(*)::int FROM "ArtistProfile" WHERE id = 'probe_del_artist') AS artist`,
    );
    await db.query("ROLLBACK");
    const after = await counts(db);
    console.log(JSON.stringify({
      database: "isolated_neon",
      rolledBack: true,
      graphCalls: 0,
      probeDeletedInsideTransaction: gone.rows[0],
      keptBefore: { connections: before.kept_connections, media: before.kept_media },
      keptAfter: { connections: after.kept_connections, media: after.kept_media },
      totalsUnchanged: before.connections === after.connections && before.media === after.media,
    }));
  } catch (error) {
    await db.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    await db.end();
  }
}

main().catch((error) => {
  console.error(String(error instanceof Error ? error.message : error).replace(/postgres(?:ql)?:\/\/\S+/gi, "[database]"));
  process.exit(1);
});
