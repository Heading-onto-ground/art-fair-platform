/**
 * Read-only community schema probe. Prefers .env (session) then .env.local.
 * Never runs DDL.
 */
import { parse } from "dotenv";
import { existsSync, readFileSync } from "fs";
import pg from "pg";

function loadCandidates() {
  const out = [];
  for (const file of [".env", ".env.local"]) {
    if (!existsSync(file)) continue;
    const parsed = parse(readFileSync(file));
    if (typeof parsed.DATABASE_URL === "string" && parsed.DATABASE_URL.trim()) {
      out.push({ file, url: parsed.DATABASE_URL.trim() });
    }
  }
  return out;
}

function shape(url) {
  const u = new URL(url.replace(/^postgres(ql)?:/i, "http:"));
  const port = u.port || "5432";
  return {
    hostSuffix: u.hostname.split(".").slice(-2).join("."),
    port,
    mode: port === "6543" ? "transaction" : port === "5432" ? "session" : "unknown",
  };
}

async function probe(url) {
  const client = new pg.Client({
    connectionString: url,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 12_000,
  });
  await client.connect();
  try {
    const tables = await client.query(
      `select table_name from information_schema.tables
       where table_schema='public' and table_name = any($1::text[])
       order by 1`,
      [["CommunityPost", "CommunityBoard", "CommunityTopic"]]
    );
    const cols = await client.query(
      `select table_name, column_name from information_schema.columns
       where table_schema='public'
         and (
           (table_name='CommunityPost' and column_name = any($1::text[]))
           or (table_name='CommunityTopic' and column_name='room')
         )
       order by 1,2`,
      [["imageUrls", "boardNumber", "viewCount", "boardId"]]
    );
    const idx = await client.query(
      `select indexname from pg_indexes
       where schemaname='public' and indexname='CommunityPost_boardId_boardNumber_key'`
    );
    const requiredCols = [
      "CommunityPost.imageUrls",
      "CommunityPost.boardNumber",
      "CommunityPost.viewCount",
      "CommunityPost.boardId",
      "CommunityTopic.room",
    ];
    const presentCols = cols.rows.map((r) => `${r.table_name}.${r.column_name}`);
    const missingColumns = requiredCols.filter((c) => !presentCols.includes(c));
    const presentTables = tables.rows.map((r) => r.table_name);
    const missingTables = ["CommunityPost", "CommunityBoard", "CommunityTopic"].filter(
      (t) => !presentTables.includes(t)
    );
    return {
      ok: missingTables.length === 0 && missingColumns.length === 0,
      presentTables,
      presentColumns: presentCols,
      missingTables,
      missingColumns,
      uniqueIndexPresent: idx.rows.length > 0,
    };
  } finally {
    await client.end();
  }
}

const candidates = loadCandidates();
if (!candidates.length) {
  console.error(JSON.stringify({ event: "community_schema_probe_error", message: "no DATABASE_URL" }));
  process.exit(1);
}

let lastError = null;
for (const candidate of candidates) {
  const meta = shape(candidate.url);
  console.log(JSON.stringify({ event: "community_schema_probe_try", file: candidate.file, ...meta }));
  try {
    const result = await probe(candidate.url);
    console.log(
      JSON.stringify(
        {
          event: "community_schema_probe_result",
          file: candidate.file,
          ...meta,
          ...result,
          note: "Read-only. No schema changes were made.",
        },
        null,
        2
      )
    );
    process.exit(result.ok ? 0 : 2);
  } catch (error) {
    lastError = error instanceof Error ? error.message.slice(0, 160) : String(error);
    console.log(JSON.stringify({ event: "community_schema_probe_retry", file: candidate.file, message: lastError }));
  }
}

console.error(JSON.stringify({ event: "community_schema_probe_error", message: lastError || "all candidates failed" }));
process.exit(1);
