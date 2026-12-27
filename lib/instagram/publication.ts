import { instagramPublicFeedEnabled } from "@/lib/discover/contentSource";
import { isPubliclyVisible } from "./syncPlanner";
import type { ConnectionRow, SyncedMediaRow } from "./types";

export type PublicSurface = "discover" | "artist_profile" | "search_api" | "sitemap";

/** Instagram-sourced rows never appear on public surfaces until Meta approval flags are both on. */
export function mayExposeInstagramOnSurface(surface: PublicSurface, env: NodeJS.ProcessEnv = process.env): boolean {
  if (!instagramPublicFeedEnabled(env)) return false;
  // Even after approval, only approved surfaces (extend later if Meta scopes differ).
  return surface === "discover" || surface === "artist_profile" || surface === "search_api" || surface === "sitemap";
}

export function isInstagramRowPubliclyExposable(
  row: SyncedMediaRow,
  connection: ConnectionRow,
  surface: PublicSurface,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (!mayExposeInstagramOnSurface(surface, env)) return false;
  return isPubliclyVisible(row, connection);
}

export type MediaExposureDto = {
  artistSelected: boolean;
  policyAllowsPublic: boolean;
  publicLive: boolean;
};

export function mediaExposure(
  row: SyncedMediaRow,
  connection: ConnectionRow,
  env: NodeJS.ProcessEnv = process.env,
): MediaExposureDto {
  const artistSelected = row.status === "PUBLISHED" && row.consentedAt !== null;
  const policyAllowsPublic = instagramPublicFeedEnabled(env);
  const publicLive = isInstagramRowPubliclyExposable(row, connection, "discover", env);
  return { artistSelected, policyAllowsPublic, publicLive };
}