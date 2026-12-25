export const ENROLLMENT_STATUSES = ["draft", "active", "paused", "ended"] as const;
export type EnrollmentStatus = (typeof ENROLLMENT_STATUSES)[number];

export const PROMOTION_PROVENANCE = ["PUBLIC", "OPERATOR_RECORDED", "AI_INFERRED"] as const;
export type PromotionProvenance = (typeof PROMOTION_PROVENANCE)[number];

/** Later reply records must keep silence separate from an explicit decline. */
export const REPLY_OUTCOMES = ["NO_REPLY", "REPLIED", "INTERESTED", "DECLINED"] as const;
export type ReplyOutcome = (typeof REPLY_OUTCOMES)[number];

export function isEnrollmentStatus(value: string): value is EnrollmentStatus {
  return (ENROLLMENT_STATUSES as readonly string[]).includes(value);
}

export function isPromotionProvenance(value: string): value is PromotionProvenance {
  return (PROMOTION_PROVENANCE as readonly string[]).includes(value);
}

export function parseOptionalDate(value: unknown): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  return date;
}

export function enrollmentPeriodError(startsAt: Date | null | undefined, endsAt: Date | null | undefined): string | null {
  if (startsAt && endsAt && endsAt.getTime() < startsAt.getTime()) return "invalid_period";
  return null;
}

export function activationError(status: EnrollmentStatus, consentAt: Date | null | undefined): string | null {
  if (status === "active" && !consentAt) return "consent_required";
  return null;
}

export function artworkSelectionError(input: {
  enrollmentArtistProfileId: string;
  artworkArtistProfileId: string;
  artworkIsPublic: boolean;
}): string | null {
  if (input.artworkArtistProfileId !== input.enrollmentArtistProfileId) return "artwork_not_owned";
  if (!input.artworkIsPublic) return "artwork_not_public";
  return null;
}

export function isNoReplyOutcome(outcome: string): boolean {
  return outcome === "NO_REPLY";
}

export function isDeclinedOutcome(outcome: string): boolean {
  return outcome === "DECLINED";
}

export const CONTENT_TYPES = ["reel", "carousel", "artist_spotlight", "interview", "other"] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];

export const CONTENT_STATUSES = ["planned", "produced", "published", "cancelled"] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

export const GALLERY_TARGET_STATUSES = ["candidate", "selected", "hold", "excluded"] as const;
export type GalleryTargetStatus = (typeof GALLERY_TARGET_STATUSES)[number];

export const GALLERY_SOURCE_TYPES = ["directory", "gallery_profile", "space"] as const;
export type GallerySourceType = (typeof GALLERY_SOURCE_TYPES)[number];

export function isContentType(value: string): value is ContentType {
  return (CONTENT_TYPES as readonly string[]).includes(value);
}

export function isContentStatus(value: string): value is ContentStatus {
  return (CONTENT_STATUSES as readonly string[]).includes(value);
}

export function isGalleryTargetStatus(value: string): value is GalleryTargetStatus {
  return (GALLERY_TARGET_STATUSES as readonly string[]).includes(value);
}

export function isGallerySourceType(value: string): value is GallerySourceType {
  return (GALLERY_SOURCE_TYPES as readonly string[]).includes(value);
}

export function artworkPromotionUseError(input: {
  enrollmentArtistProfileId: string;
  artworkArtistProfileId: string;
  artworkIsPublic: boolean;
  artworkSelected: boolean;
}): string | null {
  if (input.artworkArtistProfileId !== input.enrollmentArtistProfileId) return "artwork_not_owned";
  if (!input.artworkIsPublic) return "artwork_not_public";
  if (!input.artworkSelected) return "artwork_not_selected";
  return null;
}

export function contentPublishError(status: ContentStatus, publishUrl: string | null, publishedAt: Date | null): string | null {
  if (status !== "published") return null;
  if (!publishUrl) return "publish_url_required";
  if (!publishedAt) return "published_at_required";
  return null;
}

export function galleryTargetStatusError(input: {
  status: GalleryTargetStatus;
  introductionReason: string | null;
  fitRationale: string | null;
  holdReason: string | null;
  excludeReason: string | null;
  contactReady: boolean;
  contactBlocked: boolean;
}): string | null {
  if (input.status === "selected" && !input.introductionReason) return "introduction_reason_required";
  if (input.status === "selected" && !input.fitRationale) return "fit_rationale_required";
  if (input.status === "hold" && !input.holdReason) return "hold_reason_required";
  if (input.status === "excluded" && !input.excludeReason) return "exclude_reason_required";
  if (input.contactReady && input.contactBlocked) return "gallery_contact_blocked";
  if (input.contactReady && input.status !== "selected") return "contact_ready_requires_selected";
  return null;
}

export function publicFactError(provenance: PromotionProvenance, sourceLinks: string | null): string | null {
  if (provenance === "PUBLIC" && !sourceLinks) return "source_links_required";
  return null;
}

export function verifiedContactError(officialContact: string | null, contactVerifiedAt: Date | null): string | null {
  if (officialContact && !contactVerifiedAt) return "contact_verification_required";
  return null;
}
