/**
 * Apply the additive Instagram migration twice to an explicitly named isolated database.
 * Usage:
 *   INSTAGRAM_ISOLATED_DB_URL=... node scripts/instagram-isolated-migrate.mjs --expected-host <neon endpoint>
 * Refuses production and the Meta review database.
 */
import { readFileSync } from "fs";
import pg from "pg";

const raw = process.env.INSTAGRAM_ISOLATED_DB_URL || "";
const index = process.argv.indexOf("--expected-host");
const expected = index >= 0 ? process.argv[index + 1] : "";

async function main() {
  const url = new URL(raw);
  const host = url.hostname.toLowerCase();
  if (
    !expected ||
    host.replace("-pooler", "").split(".")[0] !== expected ||
    !host.endsWith(".neon.tech") ||
    url.pathname !== "/v8_preview" ||
    host.includes("vvdx") ||
    host.includes("ep-delicate-heart-bio6k475")
  ) {
    throw new Error("refusing_non_isolated_database");
  }
  const sql = readFileSync(new URL("../prisma/sql/add-instagram-sync.sql", import.meta.url), "utf8");
  const client = new pg.Client({ connectionString: raw, ssl: { rejectUnauthorized: false } });
  await client.connect();
  try {
    for (let run = 1; run <= 2; run += 1) {
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
      const counts = await client.query(`
        SELECT
          (SELECT count(*)::int FROM "InstagramConnection") AS connections,
          (SELECT count(*)::int FROM "InstagramMedia") AS media
      `);
      console.log(JSON.stringify({ run, ok: true, ...counts.rows[0] }));
    }
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(String(error instanceof Error ? error.message : error).replace(/postgres(?:ql)?:\/\/\S+/gi, "[database]"));
  process.exit(1);
});
