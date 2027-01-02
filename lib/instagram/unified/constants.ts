/**
 * Endpoints documented for Facebook Login for Business / Unified Login (Meta docs, 2025–2026).
 * API version shown in official examples: v27.0
 */
export const META_GRAPH_API_VERSION = "v27.0";

export const FACEBOOK_OAUTH_DIALOG_URL = `https://www.facebook.com/${META_GRAPH_API_VERSION}/dialog/oauth`;

export function graphFacebookUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `https://graph.facebook.com/${META_GRAPH_API_VERSION}${normalized}`;
}