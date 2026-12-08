import type { PrismaClient as PrismaClientType } from "@prisma/client";
import { COMMUNITY_BOARD_LIST_SQL } from "./community/boardColumns";
import { assertPreviewDatabase } from "./previewDatabase";

assertPreviewDatabase();

const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");
const { Pool } = require("pg");

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClientType;
  pool?: any;
  adapter?: any;
};

// Neon/session poolers often cap concurrent DB sessions (e.g. 15). Each Vercel lambda
// keeps its own Pool; default pg max (10) × warm instances blows that limit quickly.
const parsedPoolMax = Number.parseInt(String(process.env.DATABASE_POOL_MAX || ""), 10);
const poolMax =
  Number.isFinite(parsedPoolMax) && parsedPoolMax > 0
    ? parsedPoolMax
    : process.env.NODE_ENV === "production"
      ? 1
      : 10;

function databaseSsl(connectionString: string | undefined) {
  try {
    const host = new URL(connectionString ?? "").hostname;
    if (host === "localhost" || host === "127.0.0.1" || host === "::1") return false;
  } catch {
    // Hosted databases keep the default below.
  }
  return { rejectUnauthorized: false as const };
}

const pool =
  globalForPrisma.pool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: databaseSsl(process.env.DATABASE_URL),
    max: poolMax,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000,
  });

// Community photos live on the post row. Add the column before the first query
// so a deploy does not fail while the migration is catching up.
if (!globalForPrisma.pool) {
  const connect = pool.connect.bind(pool);
  let imagesReady: Promise<void> | null = null;
  const ensurePostImages = (): Promise<void> => {
    if (!imagesReady) {
      imagesReady = connect().then(async (client: { query: (sql: string) => Promise<unknown>; release: () => void }) => {
        const statements = [
          `ALTER TABLE "CommunityPost" ADD COLUMN IF NOT EXISTS "imageUrls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[]`,
          `UPDATE "CommunityPost" SET "imageUrls" = ARRAY["imageUrl"] WHERE "imageUrl" IS NOT NULL AND btrim("imageUrl") <> '' AND cardinality("imageUrls") = 0`,
          ...COMMUNITY_BOARD_LIST_SQL,
        ];
        try {
          for (const statement of statements) {
            try {
              await client.query(statement);
            } catch (error: unknown) {
              console.error("community post column", error instanceof Error ? error.message : "unavailable");
            }
          }
        } finally {
          client.release();
        }
      }).catch((error: unknown) => {
        imagesReady = null;
        console.error("community post image column", error instanceof Error ? error.message : "unavailable");
      });
    }
    return imagesReady ?? Promise.resolve();
  };
  pool.connect = ((...args: Parameters<typeof connect>) => ensurePostImages().then(() => connect(...args))) as typeof pool.connect;
}

const adapter = globalForPrisma.adapter ?? new PrismaPg(pool);

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter,
    log: ["error", "warn"],
  });

// Reuse pool + client across warm serverless invocations (and in dev).
// Omitting this in production caused a new Pool per request and DB connection exhaustion.
globalForPrisma.pool = pool;
globalForPrisma.adapter = adapter;
globalForPrisma.prisma = prisma;
