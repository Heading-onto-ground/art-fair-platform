import type { PrismaClient as PrismaClientType } from "@prisma/client";
import { assertPreviewDatabase } from "./previewDatabase";
import {
  describeDatabaseUrl,
  isSessionPoolerRisk,
  resolvePoolMax,
} from "./prismaPoolConfig";
import { assessSupabasePoolerCompat } from "./supabasePoolerCompat";

assertPreviewDatabase();

const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");
const { Pool } = require("pg");

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClientType;
  pool?: any;
  adapter?: any;
  poolModeWarned?: boolean;
};

// Each Vercel isolate keeps its own Pool. Session-mode Supabase poolers
// (port 5432) cap pinned server sessions (often pool_size: 15). Keep max=1
// in production and prefer the transaction pooler (port 6543) in DATABASE_URL.
const poolMax = resolvePoolMax({
  envPoolMax: process.env.DATABASE_POOL_MAX,
  nodeEnv: process.env.NODE_ENV,
});

function databaseSsl(connectionString: string | undefined) {
  try {
    const host = new URL(connectionString ?? "").hostname;
    if (host === "localhost" || host === "127.0.0.1" || host === "::1") return false;
  } catch {
    // Hosted databases keep the default below.
  }
  return { rejectUnauthorized: false as const };
}

const urlShape = describeDatabaseUrl(process.env.DATABASE_URL);
if (!globalForPrisma.poolModeWarned) {
  globalForPrisma.poolModeWarned = true;
  const compat = assessSupabasePoolerCompat(urlShape);
  if (compat.blockers.length || compat.warnings.length || isSessionPoolerRisk(urlShape)) {
    console.warn(
      JSON.stringify({
        event: "db_pooler_mode_warning",
        mode: urlShape.mode,
        port: urlShape.port,
        blockers: compat.blockers,
        warnings: compat.warnings,
        message:
          "Prefer Supabase transaction pooler port 6543 with pgbouncer=true for serverless. Keep DIRECT_URL for Prisma CLI.",
      })
    );
  }
}

const pool =
  globalForPrisma.pool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: databaseSsl(process.env.DATABASE_URL),
    max: poolMax,
    // Release idle clients promptly so session-mode slots are not held.
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
    allowExitOnIdle: true,
  });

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

export const prismaPoolInfo = {
  max: poolMax,
  mode: urlShape.mode,
  port: urlShape.port,
};
