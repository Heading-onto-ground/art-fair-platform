import { describe, expect, it } from "vitest";
import {
  activationError,
  artworkPromotionUseError,
  artworkSelectionError,
  contentPublishError,
  enrollmentPeriodError,
  galleryTargetStatusError,
  isDeclinedOutcome,
  isNoReplyOutcome,
  publicFactError,
  verifiedContactError,
  contactSendRecordError,
  draftApprovalError,
  draftFingerprint,
  enrollmentContactBlockError,
} from "@/lib/promotion/policy";

describe("promotion policy", () => {
  it("requires consent before activation", () => {
    expect(activationError("active", null)).toBe("consent_required");
    expect(activationError("draft", null)).toBeNull();
    expect(activationError("active", new Date("2026-12-25"))).toBeNull();
  });

  it("rejects an end date before the start date", () => {
    expect(enrollmentPeriodError(new Date("2026-12-10"), new Date("2026-12-01"))).toBe("invalid_period");
    expect(enrollmentPeriodError(new Date("2026-12-01"), new Date("2026-12-10"))).toBeNull();
  });

  it("blocks another artist's work and private works", () => {
    expect(
      artworkSelectionError({
        enrollmentArtistProfileId: "artist-a",
        artworkArtistProfileId: "artist-b",
        artworkIsPublic: true,
      }),
    ).toBe("artwork_not_owned");
    expect(
      artworkSelectionError({
        enrollmentArtistProfileId: "artist-a",
        artworkArtistProfileId: "artist-a",
        artworkIsPublic: false,
      }),
    ).toBe("artwork_not_public");
    expect(
      artworkSelectionError({
        enrollmentArtistProfileId: "artist-a",
        artworkArtistProfileId: "artist-a",
        artworkIsPublic: true,
      }),
    ).toBeNull();
  });

  it("blocks new promotion use of private, unselected, or foreign works", () => {
    expect(
      artworkPromotionUseError({
        enrollmentArtistProfileId: "artist-a",
        artworkArtistProfileId: "artist-a",
        artworkIsPublic: false,
        artworkSelected: true,
      }),
    ).toBe("artwork_not_public");
    expect(
      artworkPromotionUseError({
        enrollmentArtistProfileId: "artist-a",
        artworkArtistProfileId: "artist-a",
        artworkIsPublic: true,
        artworkSelected: false,
      }),
    ).toBe("artwork_not_selected");
    expect(
      artworkPromotionUseError({
        enrollmentArtistProfileId: "artist-a",
        artworkArtistProfileId: "artist-b",
        artworkIsPublic: true,
        artworkSelected: true,
      }),
    ).toBe("artwork_not_owned");
  });

  it("requires a publish URL and date before content is marked published", () => {
    expect(contentPublishError("published", null, new Date())).toBe("publish_url_required");
    expect(contentPublishError("published", "https://example.com/p", null)).toBe("published_at_required");
    expect(contentPublishError("planned", null, null)).toBeNull();
  });

  it("requires a fit reason before selecting a gallery and blocks contact-ready when unsubscribed", () => {
    expect(
      galleryTargetStatusError({
        status: "selected",
        introductionReason: null,
        fitRationale: "fits",
        holdReason: null,
        excludeReason: null,
        contactReady: false,
        contactBlocked: false,
      }),
    ).toBe("introduction_reason_required");
    expect(
      galleryTargetStatusError({
        status: "selected",
        introductionReason: "program fit",
        fitRationale: "shown similar painting",
        holdReason: null,
        excludeReason: null,
        contactReady: true,
        contactBlocked: true,
      }),
    ).toBe("gallery_contact_blocked");
  });

  it("does not store unverified public facts or contacts", () => {
    expect(publicFactError("PUBLIC", null)).toBe("source_links_required");
    expect(verifiedContactError("info@gallery.test", null)).toBe("contact_verification_required");
    expect(verifiedContactError(null, null)).toBeNull();
  });

  it("does not treat a missing reply as a rejection", () => {
    expect(isNoReplyOutcome("NO_REPLY")).toBe(true);
    expect(isDeclinedOutcome("NO_REPLY")).toBe(false);
    expect(isDeclinedOutcome("DECLINED")).toBe(true);
  });

  it("blocks new contact when enrollment ended or consent is missing", () => {
    expect(enrollmentContactBlockError({ status: "ended", consentAt: new Date() })).toBe("enrollment_ended");
    expect(enrollmentContactBlockError({ status: "paused", consentAt: new Date() })).toBe("enrollment_paused");
    expect(enrollmentContactBlockError({ status: "active", consentAt: null })).toBe("consent_withdrawn");
    expect(enrollmentContactBlockError({ status: "active", consentAt: new Date() })).toBeNull();
  });

  it("requires selected gallery, consent, recipient, and body before approval", () => {
    expect(
      draftApprovalError({
        artistConsentConfirmed: true,
        recipient: "info@gallery.test",
        body: "Hello",
        gallerySelected: false,
        galleryBlocked: false,
      }),
    ).toBe("gallery_not_selected");
    expect(
      draftApprovalError({
        artistConsentConfirmed: false,
        recipient: "info@gallery.test",
        body: "Hello",
        gallerySelected: true,
        galleryBlocked: false,
      }),
    ).toBe("artist_consent_required");
  });

  it("blocks send records for unapproved or edited drafts", () => {
    const fingerprint = draftFingerprint({
      channel: "email",
      recipient: "info@gallery.test",
      subject: "Intro",
      body: "Hello",
      artworkId: "work-1",
      galleryTargetId: "gal-1",
      portfolioUrl: "https://rob-roleofbridge.com/artist/public/1wh13",
    });
    expect(
      contactSendRecordError({
        draftStatus: "draft",
        currentFingerprint: fingerprint,
        approvedFingerprint: fingerprint,
        enrollmentBlock: null,
        galleryBlocked: false,
        artworkPublic: true,
      }),
    ).toBe("draft_not_approved");
    expect(
      contactSendRecordError({
        draftStatus: "approved",
        currentFingerprint: `${fingerprint}-edited`,
        approvedFingerprint: fingerprint,
        enrollmentBlock: null,
        galleryBlocked: false,
        artworkPublic: true,
      }),
    ).toBe("draft_needs_reapproval");
    expect(
      contactSendRecordError({
        draftStatus: "approved",
        currentFingerprint: fingerprint,
        approvedFingerprint: fingerprint,
        enrollmentBlock: null,
        galleryBlocked: true,
        artworkPublic: true,
      }),
    ).toBe("gallery_contact_blocked");
    expect(
      contactSendRecordError({
        draftStatus: "approved",
        currentFingerprint: fingerprint,
        approvedFingerprint: fingerprint,
        enrollmentBlock: null,
        galleryBlocked: false,
        artworkPublic: false,
      }),
    ).toBe("artwork_not_public");
  });
});
