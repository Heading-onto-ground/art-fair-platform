import { classifyDbError, type DbErrorCategory } from "@/lib/dbErrors";

export type OpsLogFields = {
  route?: string;
  requestId?: string | null;
  category?: DbErrorCategory | string;
  durationMs?: number;
  extra?: Record<string, string | number | boolean | null | undefined>;
};

function safeExtra(extra: OpsLogFields["extra"]) {
  if (!extra) return {};
  const out: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(extra)) {
    const lower = key.toLowerCase();
    if (
      lower.includes("password") ||
      lower.includes("token") ||
      lower.includes("secret") ||
      lower.includes("cookie") ||
      lower.includes("authorization") ||
      lower.includes("email")
    ) {
      continue;
    }
    if (value === undefined) continue;
    out[key] = value;
  }
  return out;
}

/**
 * Structured ops log line for Vercel runtime search (no secrets).
 * Example query: category:connection_saturation
 */
export function logOpsEvent(
  level: "info" | "warn" | "error",
  event: string,
  fields: OpsLogFields = {}
) {
  const payload = {
    ts: new Date().toISOString(),
    event,
    level,
    route: fields.route ?? null,
    requestId: fields.requestId ?? null,
    category: fields.category ?? null,
    deploymentId: process.env.VERCEL_DEPLOYMENT_ID ?? null,
    region: process.env.VERCEL_REGION ?? null,
    runtime: process.env.VERCEL ? "vercel" : "local",
    durationMs: fields.durationMs ?? null,
    ...safeExtra(fields.extra),
  };
  const line = JSON.stringify(payload);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

export function logDbFailure(route: string, error: unknown, requestId?: string | null) {
  const category = classifyDbError(error);
  const message = error instanceof Error ? error.message.slice(0, 240) : "non-error throw";
  logOpsEvent("error", "db_failure", {
    route,
    requestId,
    category,
    extra: { message },
  });
  return category;
}
