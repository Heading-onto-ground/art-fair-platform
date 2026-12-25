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
