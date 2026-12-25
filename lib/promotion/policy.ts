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

export const CONTACT_CHANNELS = ["email", "instagram_dm", "other"] as const;
export type ContactChannel = (typeof CONTACT_CHANNELS)[number];

export const CONTACT_DRAFT_STATUSES = ["draft", "review", "approved", "rejected"] as const;
export type ContactDraftStatus = (typeof CONTACT_DRAFT_STATUSES)[number];

export const CONTACT_EVENT_RESULTS = ["sent", "failed"] as const;
export type ContactEventResult = (typeof CONTACT_EVENT_RESULTS)[number];

export function isContactChannel(value: string): value is ContactChannel {
  return (CONTACT_CHANNELS as readonly string[]).includes(value);
}

export function isContactDraftStatus(value: string): value is ContactDraftStatus {
  return (CONTACT_DRAFT_STATUSES as readonly string[]).includes(value);
}

export function isContactEventResult(value: string): value is ContactEventResult {
  return (CONTACT_EVENT_RESULTS as readonly string[]).includes(value);
}

export function enrollmentContactBlockError(input: {
  status: string;
  consentAt: Date | null;
}): string | null {
  if (input.status === "ended") return "enrollment_ended";
  if (input.status === "paused") return "enrollment_paused";
  if (input.status !== "active") return "enrollment_not_active";
  if (!input.consentAt) return "consent_withdrawn";
  return null;
}

export function draftApprovalError(input: {
  artistConsentConfirmed: boolean;
  recipient: string | null;
  body: string | null;
  gallerySelected: boolean;
  galleryBlocked: boolean;
}): string | null {
  if (!input.gallerySelected) return "gallery_not_selected";
  if (input.galleryBlocked) return "gallery_contact_blocked";
  if (!input.artistConsentConfirmed) return "artist_consent_required";
  if (!input.recipient) return "recipient_required";
  if (!input.body) return "body_required";
  return null;
}

export function contactSendRecordError(input: {
  draftStatus: string;
  currentFingerprint: string;
  approvedFingerprint: string | null;
  enrollmentBlock: string | null;
  galleryBlocked: boolean;
  artworkPublic: boolean | null;
}): string | null {
  if (input.enrollmentBlock) return input.enrollmentBlock;
  if (input.galleryBlocked) return "gallery_contact_blocked";
  if (input.artworkPublic === false) return "artwork_not_public";
  if (input.draftStatus !== "approved") return "draft_not_approved";
  if (!input.approvedFingerprint || input.approvedFingerprint !== input.currentFingerprint) {
    return "draft_needs_reapproval";
  }
  return null;
}

export function draftFingerprint(input: {
  channel: string;
  recipient: string | null;
  subject: string | null;
  body: string;
  artworkId: string | null;
  galleryTargetId: string;
  portfolioUrl: string | null;
}): string {
  return [
    input.channel,
    input.recipient || "",
    input.subject || "",
    input.body,
    input.artworkId || "",
    input.galleryTargetId,
    input.portfolioUrl || "",
  ].join("\n");
}
