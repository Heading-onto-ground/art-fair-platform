import { describe, expect, it } from "vitest";
import {
  activationError,
  artworkSelectionError,
  enrollmentPeriodError,
  isDeclinedOutcome,
  isNoReplyOutcome,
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

  it("does not treat a missing reply as a rejection", () => {
    expect(isNoReplyOutcome("NO_REPLY")).toBe(true);
    expect(isDeclinedOutcome("NO_REPLY")).toBe(false);
    expect(isDeclinedOutcome("DECLINED")).toBe(true);
  });
});
