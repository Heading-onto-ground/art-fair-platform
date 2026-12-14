import type { DatabaseUrlShape } from "@/lib/prismaPoolConfig";

/**
 * Compatibility notes for Prisma 7.x + @prisma/adapter-pg + node-pg
 * against Supabase poolers. Based on Prisma and Supabase docs (Dec 2026).
 *
 * Official guidance:
 * - Serverless apps should use Transaction pooler port 6543.
 * - Append `pgbouncer=true` on DATABASE_URL so Prisma disables prepared
 *   statements when talking through transaction pooling.
 * - Prisma CLI / migrations should use DIRECT_URL (session or direct), not 6543.
 * - Instantiating with PrismaPg + pooled DATABASE_URL is the documented pattern.
 *
 * Residual risks that docs alone cannot clear:
 * - Runtime DDL / long transactions / session features still break on Tx mode.
 * - Driver-adapter behavior of `pgbouncer=true` should be smoke-tested on Preview
 *   with an isolated DB before Production cutover.
 */

export type PoolerCompatAssessment = {
  recommendedRuntimeMode: "transaction";
  pgbouncerParamRecommended: boolean;
  prismaCliShouldUseDirectUrl: boolean;
  adapterPgSupported: boolean;
  blockers: string[];
  warnings: string[];
  docsBasis: string[];
};

export function assessSupabasePoolerCompat(shape: DatabaseUrlShape): PoolerCompatAssessment {
  const blockers: string[] = [];
  const warnings: string[] = [];

  if (!shape.present || !shape.parseable) {
    blockers.push("DATABASE_URL missing or unparseable");
  }

  if (shape.mode === "session") {
    blockers.push(
      "Runtime DATABASE_URL is session pooler (port 5432). Serverless can hit EMAXCONNSESSION."
    );
  }

  if (shape.mode === "transaction" && !shape.pgbouncerFlag) {
    warnings.push(
      "Transaction pooler without pgbouncer=true. Official Prisma/Supabase serverless docs append pgbouncer=true to disable prepared statements."
    );
  }

  if (shape.mode === "transaction" && shape.pgbouncerFlag) {
    warnings.push(
      "pgbouncer=true is present. Confirm with a Preview smoke test that SELECT 1 and a normal Prisma findFirst succeed under adapter-pg."
    );
  }

  return {
    recommendedRuntimeMode: "transaction",
    pgbouncerParamRecommended: true,
    prismaCliShouldUseDirectUrl: true,
    adapterPgSupported: true,
    blockers,
    warnings,
    docsBasis: [
      "https://www.prisma.io/docs/orm/overview/databases/supabase",
      "https://supabase.com/docs/guides/database/prisma",
      "https://supabase.com/docs/guides/database/prisma/prisma-troubleshooting",
    ],
  };
}
