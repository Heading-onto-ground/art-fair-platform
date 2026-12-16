import { NextResponse } from "next/server";
import { describeDatabaseUrl, isSessionPoolerRisk } from "@/lib/prismaPoolConfig";
import { prisma, prismaPoolInfo } from "@/lib/prisma";
import { classifyDbError } from "@/lib/dbErrors";
import { isCronAuthorized } from "@/lib/cronAuth";
import { getAdminSession } from "@/lib/adminAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isAuthorized(req: Request): boolean {
  if (getAdminSession()) return true;
  return isCronAuthorized(req, {
    allowAdminSession: true,
    allowDevWithoutSecret: true,
  });
}

/**
 * Operator DB health probe.
 * Requires admin session cookie or CRON_SECRET (Bearer / x-cron-secret).
 * Never returns connection strings, passwords, emails, or raw DB error text.
 */
export async function GET(req: Request) {
  if (!isAuthorized(req)) {
    return NextResponse.json(
      { ok: false, error: "unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const shape = describeDatabaseUrl(process.env.DATABASE_URL);
  const started = Date.now();
  let ok = false;
  let category: string | null = null;

  try {
    await prisma.$queryRawUnsafe(`SELECT 1 AS ok`);
    ok = true;
  } catch (error) {
    category = classifyDbError(error);
  }

  return NextResponse.json(
    {
      ok,
      durationMs: Date.now() - started,
      pool: {
        max: prismaPoolInfo.max,
        mode: shape.mode,
        // Port alone is enough for operators to distinguish 5432 vs 6543.
        port: shape.port,
        sessionPoolerRisk: isSessionPoolerRisk(shape),
        pgbouncerFlag: shape.pgbouncerFlag,
      },
      deploymentId: process.env.VERCEL_DEPLOYMENT_ID ?? null,
      region: process.env.VERCEL_REGION ?? null,
      category,
    },
    {
      status: ok ? 200 : 503,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
