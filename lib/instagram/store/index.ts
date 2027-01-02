import { loadInstagramConfig } from "../config";
import { getMemoryInstagramStore, MemoryInstagramStore } from "./memory";
import type { InstagramStore } from "./types";

export function getInstagramStore(): InstagramStore {
  const config = loadInstagramConfig();
  if (process.env.INSTAGRAM_STORE === "sql" || config?.store === "sql") {
    // A configured SQL store must never silently fall back to process memory.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getSqlInstagramStore } = require("./sql") as { getSqlInstagramStore: () => InstagramStore };
    return getSqlInstagramStore();
  }
  if (process.env.VERCEL_ENV === "production" || process.env.VERCEL_ENV === "preview") {
    throw new Error("instagram_sql_store_required");
  }
  return getMemoryInstagramStore();
}

export function resetInstagramStoreForTests(): void {
  const g = globalThis as unknown as { __robInstagramMemoryStore?: MemoryInstagramStore };
  g.__robInstagramMemoryStore = new MemoryInstagramStore();
}
