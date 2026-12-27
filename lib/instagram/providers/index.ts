import { loadInstagramConfig } from "../config";
import type { InstagramAuthProvider, InstagramLoginProviderKind } from "./types";
import { createInstagramLoginProvider } from "./instagramLoginProvider";
import { createUnifiedLoginProvider } from "./unifiedLoginProvider";
import { budgetedHttp } from "../runtimeBudget";

export function resolveLoginProviderKind(env: NodeJS.ProcessEnv = process.env): InstagramLoginProviderKind {
  const explicit = String(env.INSTAGRAM_LOGIN_PROVIDER || "").trim().toLowerCase();
  if (explicit === "unified_login" || explicit === "unified") return "unified_login";
  if (explicit === "instagram_login" || explicit === "instagram") return "instagram_login";
  if (String(env.INSTAGRAM_CONFIG_ID || "").trim()) return "unified_login";
  return "instagram_login";
}

export function getInstagramAuthProvider(): InstagramAuthProvider | null {
  const config = loadInstagramConfig();
  if (!config) return null;
  const kind = resolveLoginProviderKind();
  if (kind === "unified_login") return createUnifiedLoginProvider(config, budgetedHttp());
  return createInstagramLoginProvider(config, budgetedHttp());
}