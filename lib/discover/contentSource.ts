/**
 * Content sources are managed independently. Each has its own consent basis,
 * storage rights and deletion policy, so a change to one never changes the other.
 *
 * ROB_NATIVE    - the artist posted the work on ROB themselves.
 * INSTAGRAM_API - media read through the Instagram API with the artist's authorization.
 */
export const CONTENT_SOURCES = ["ROB_NATIVE", "INSTAGRAM_API"] as const;
export type ContentSource = (typeof CONTENT_SOURCES)[number];

export type SourcePolicy = {
  source: ContentSource;
  /** What the artist agreed to before the item can be public. */
  publicConsent: string;
  /** What ROB may keep. */
  storage: string;
  /** What happens when the artist deletes or revokes. */
  deletion: string;
  /** True when public display depends on a Meta decision that has not been confirmed. */
  dependsOnMetaApproval: boolean;
};

export const SOURCE_POLICIES: Record<ContentSource, SourcePolicy> = {
  ROB_NATIVE: {
    source: "ROB_NATIVE",
    publicConsent: "Artist uploads the work on ROB and keeps isPublic on.",
    storage: "ROB stores the original file the artist uploaded.",
    deletion: "Artist deletes the post on ROB; it leaves every public surface.",
    dependsOnMetaApproval: false,
  },
  INSTAGRAM_API: {
    source: "INSTAGRAM_API",
    publicConsent: "Artist connects Instagram, then selects each post (or a tag/auto rule they set).",
    storage: "Metadata and a short-lived CDN URL only. No copy of the image file.",
    deletion: "Post deleted on Instagram, connection revoked, or deletion requested: content is purged and hidden.",
    dependsOnMetaApproval: true,
  },
};

type Env = Record<string, string | undefined>;

/**
 * The Instagram public feed is OFF unless two separate switches are on:
 * the feature flag, and an explicit record that Meta approved this use case.
 * Technical access alone must never turn it on.
 */
export function instagramPublicFeedEnabled(env: Env = process.env): boolean {
  if (env.INSTAGRAM_TEST_HOST === "1") return false;
  return env.DISCOVER_INSTAGRAM_PUBLIC_FEED === "on" && env.META_USE_CASE_APPROVED === "yes";
}

export function enabledSources(env: Env = process.env): ContentSource[] {
  return instagramPublicFeedEnabled(env) ? ["ROB_NATIVE", "INSTAGRAM_API"] : ["ROB_NATIVE"];
}

export type PromotionKind = "ARTIST_UPLOADED_ORIGINAL" | "INSTAGRAM_REFERENCE";

/**
 * Only a file the artist uploaded themselves becomes an independent ROB_NATIVE work.
 * An Instagram reference keeps INSTAGRAM_API rules, whatever the artist does in the UI.
 */
export function sourceForPromotion(kind: PromotionKind): ContentSource {
  return kind === "ARTIST_UPLOADED_ORIGINAL" ? "ROB_NATIVE" : "INSTAGRAM_API";
}
