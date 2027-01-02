import { AsyncLocalStorage } from "node:async_hooks";
import { createMemoryUsageLedger, readDailyCallCap, startOfUtcDay, type ApiUsageLedger, type ApiUsageSource } from "./apiBudget";
import type { InstagramStore } from "./store/types";

export class BudgetLedgerError extends Error {
  constructor() {
    super("usage_ledger_unavailable");
  }
}

export type RuntimeBudget = {
  count: number;
  consume(): Promise<void>;
};

const g = globalThis as unknown as {
  __robInstagramBudgetContext?: AsyncLocalStorage<RuntimeBudget>;
  __robInstagramMemoryUsage?: ApiUsageLedger;
};

const context = g.__robInstagramBudgetContext ?? new AsyncLocalStorage<RuntimeBudget>();
g.__robInstagramBudgetContext = context;

export function getMemoryUsageLedger(): ApiUsageLedger {
  if (!g.__robInstagramMemoryUsage) g.__robInstagramMemoryUsage = createMemoryUsageLedger();
  return g.__robInstagramMemoryUsage;
}

export function resetMemoryUsageLedger(): void {
  g.__robInstagramMemoryUsage = createMemoryUsageLedger();
}

export async function getRuntimeUsageLedger(store: InstagramStore): Promise<ApiUsageLedger | null> {
  if (store.kind === "sql") {
    const { getSqlUsageLedger } = await import("./store/sql");
    return getSqlUsageLedger();
  }
  if (readDailyCallCap() !== null) return getMemoryUsageLedger();
  return null;
}

/** Every Meta request in OAuth, sync, refresh and oEmbed reserves from the same daily ledger. */
export async function createRuntimeBudget(
  store: InstagramStore,
  connectionId: string,
  source: ApiUsageSource,
): Promise<RuntimeBudget | null> {
  const ledger = await getRuntimeUsageLedger(store);
  if (!ledger) return null;
  const cap = readDailyCallCap();
  if (cap === null) throw new Error("daily_cap_unset");
  const used = await ledger.usedSince(startOfUtcDay(new Date()));
  if (used >= cap) throw new Error("api_budget_exceeded");
  const budget: RuntimeBudget = {
    count: 0,
    async consume() {
      const entry = { connectionId, source, calls: 1, createdAt: new Date() };
      if (!ledger.reserve) throw new Error("usage_ledger_required");
      let reserved: boolean;
      try {
        reserved = await ledger.reserve(entry, cap);
      } catch {
        throw new BudgetLedgerError();
      }
      if (!reserved) throw new Error("api_budget_exceeded");
      budget.count += 1;
    },
  };
  return budget;
}

export function currentRuntimeBudget(): RuntimeBudget | undefined {
  return context.getStore();
}

export function withRuntimeBudget<T>(budget: RuntimeBudget | null, fn: () => Promise<T>): Promise<T> {
  return budget ? context.run(budget, fn) : fn();
}

type Http = {
  fetch: (input: string | URL | RequestInfo, init?: RequestInit) => Promise<Response>;
};

/** Wrap provider HTTP so each actual request is reserved immediately before it is sent. */
export function budgetedHttp(http: Http = { fetch: (input, init) => fetch(input, init) }): Http {
  return {
    fetch: async (input, init) => {
      const budget = context.getStore();
      if (budget) await budget.consume();
      return http.fetch(input, init);
    },
  };
}
