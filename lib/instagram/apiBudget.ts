import crypto from "crypto";

export type ApiUsageSource = "auto" | "manual" | "oauth" | "oembed";

export type ApiUsageEntry = {
  id?: string;
  connectionId: string;
  source: ApiUsageSource;
  calls: number;
  createdAt: Date;
};

export type ApiUsageLedger = {
  record(entry: ApiUsageEntry): Promise<void>;
  usedSince(at: Date): Promise<number>;
  /** Atomically reserve calls before contacting Meta. */
  reserve?(entry: ApiUsageEntry, cap: number): Promise<boolean>;
};

export type CallMeter = {
  count: number;
  max: number;
  allow(calls?: number): void;
};

/** Hard stop before a Graph request. Count moves only when the request is allowed. */
export function createCallMeter(max: number): CallMeter {
  return {
    count: 0,
    max,
    allow(calls = 1) {
      if (!Number.isInteger(calls) || calls < 1) throw new Error("api_budget_exceeded");
      if (this.count + calls > this.max) throw new Error("api_budget_exceeded");
      this.count += calls;
    },
  };
}

export function createMemoryUsageLedger(): ApiUsageLedger {
  const rows: Required<ApiUsageEntry>[] = [];
  return {
    async record(entry) {
      rows.push({
        id: entry.id ?? crypto.randomUUID(),
        connectionId: entry.connectionId,
        source: entry.source,
        calls: entry.calls,
        createdAt: entry.createdAt,
      });
    },
    async usedSince(at) {
      return rows.reduce((sum, row) => (row.createdAt.getTime() >= at.getTime() ? sum + row.calls : sum), 0);
    },
    async reserve(entry, cap) {
      const start = startOfUtcDay(entry.createdAt).getTime();
      const used = rows.reduce((sum, row) => (row.createdAt.getTime() >= start ? sum + row.calls : sum), 0);
      if (used + entry.calls > cap) return false;
      rows.push({ ...entry, id: entry.id ?? crypto.randomUUID() });
      return true;
    },
  };
}

/** Missing or non-numeric caps stay unset. Zero is a real cap and blocks every run. */
export function readDailyCallCap(env: Record<string, string | undefined> = process.env): number | null {
  const raw = String(env.INSTAGRAM_DAILY_CALL_CAP ?? "").trim();
  if (!/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : null;
}

export function startOfUtcDay(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function autoSyncStartDecision(input: {
  enabled: boolean;
  cap: number | null;
  used: number;
}): { run: false; reason: "disabled" | "daily_cap_unset" | "api_budget" } | { run: true; remaining: number } {
  if (!input.enabled) return { run: false, reason: "disabled" };
  if (input.cap === null) return { run: false, reason: "daily_cap_unset" };
  if (input.used >= input.cap) return { run: false, reason: "api_budget" };
  return { run: true, remaining: input.cap - input.used };
}
