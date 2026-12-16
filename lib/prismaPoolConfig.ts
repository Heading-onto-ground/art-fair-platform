/**
 * Pure helpers for serverless Postgres pool sizing and pooler mode detection.
 * Secrets are never returned — only host/port/mode shape.
 */

export type PoolerMode = "session" | "transaction" | "direct" | "unknown";

export type DatabaseUrlShape = {
  present: boolean;
  parseable: boolean;
  host: string | null;
  port: number | null;
  mode: PoolerMode;
  pgbouncerFlag: boolean;
  connectionLimitParam: number | null;
};

export function resolvePoolMax(input: {
  envPoolMax?: string | undefined;
  nodeEnv?: string | undefined;
  defaultProdMax?: number;
  defaultDevMax?: number;
}): number {
  const parsed = Number.parseInt(String(input.envPoolMax ?? ""), 10);
  if (Number.isFinite(parsed) && parsed > 0) return parsed;
  const isProd = (input.nodeEnv ?? process.env.NODE_ENV) === "production";
  return isProd ? (input.defaultProdMax ?? 1) : (input.defaultDevMax ?? 10);
}

export function describeDatabaseUrl(connectionString: string | undefined | null): DatabaseUrlShape {
  if (!connectionString || !String(connectionString).trim()) {
    return {
      present: false,
      parseable: false,
      host: null,
      port: null,
      mode: "unknown",
      pgbouncerFlag: false,
      connectionLimitParam: null,
    };
  }
  try {
    const normalized = String(connectionString).trim().replace(/^postgres(ql)?:/i, "http:");
    const url = new URL(normalized);
    const host = url.hostname.toLowerCase();
    const port = url.port ? Number(url.port) : host.includes("pooler.supabase.com") ? 5432 : 5432;
    const pgbouncerFlag = url.searchParams.get("pgbouncer") === "true";
    const rawLimit = url.searchParams.get("connection_limit");
    const connectionLimitParam =
      rawLimit && Number.isFinite(Number(rawLimit)) ? Number(rawLimit) : null;

    let mode: PoolerMode = "unknown";
    if (host.includes("pooler.supabase.com")) {
      mode = port === 6543 ? "transaction" : port === 5432 ? "session" : "unknown";
    } else if (host.startsWith("db.") && host.endsWith(".supabase.co")) {
      mode = "direct";
    } else if (host === "localhost" || host === "127.0.0.1") {
      mode = "direct";
    }

    return {
      present: true,
      parseable: true,
      host,
      port,
      mode,
      pgbouncerFlag,
      connectionLimitParam,
    };
  } catch {
    return {
      present: true,
      parseable: false,
      host: null,
      port: null,
      mode: "unknown",
      pgbouncerFlag: false,
      connectionLimitParam: null,
    };
  }
}

/** Session-mode poolers pin one server connection per client — unsafe under many serverless instances. */
export function isSessionPoolerRisk(shape: DatabaseUrlShape): boolean {
  return shape.mode === "session";
}
