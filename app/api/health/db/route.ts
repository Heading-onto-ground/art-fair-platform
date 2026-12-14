import { NextResponse } from "next/server";
import { describeDatabaseUrl, isSessionPoolerRisk } from "@/lib/prismaPoolConfig";
import { prisma, prismaPoolInfo } from "@/lib/prisma";
import { classifyDbError } from "@/lib/dbErrors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Lightweight DB health probe for operators.
 * Does not print connection strings, passwords, or emails.
 */
export async function GET() {
  const shape = describeDatabaseUrl(process.env.DATABASE_URL);
  const started = Date.now();
  let ok = false;
  let category: string | null = null;
  let message: string | null = null;

  try {
    await prisma.$queryRawUnsafe(`SELECT 1 AS ok`);
    ok = true;
  } catch (error) {
    category = classifyDbError(error);
    message = error instanceof Error ? error.message.slice(0, 160) : "query failed";
  }

  const status = ok ? 200 : 503;
  return NextResponse.json(
    {
      ok,
      durationMs: Date.now() - started,
      pool: {
        max: prismaPoolInfo.max,
        mode: shape.mode,
        port: shape.port,
        sessionPoolerRisk: isSessionPoolerRisk(shape),
        pgbouncerFlag: shape.pgbouncerFlag,
      },
      deploymentId: process.env.VERCEL_DEPLOYMENT_ID ?? null,
      region: process.env.VERCEL_REGION ?? null,
      category,
      message: ok ? null : message,
    },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
