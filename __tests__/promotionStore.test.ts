import { beforeEach, describe, expect, it, vi } from "vitest";

const artistProfileFindUnique = vi.fn();
const promotionEnrollmentFindUnique = vi.fn();
const promotionEnrollmentCreate = vi.fn();
const artworkFindUnique = vi.fn();
const promotionSelectedWorkFindUnique = vi.fn();
const promotionSelectedWorkFindFirst = vi.fn();
const promotionSelectedWorkCreate = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    artistProfile: { findUnique: (...args: unknown[]) => artistProfileFindUnique(...args) },
    promotionEnrollment: {
      findUnique: (...args: unknown[]) => promotionEnrollmentFindUnique(...args),
      create: (...args: unknown[]) => promotionEnrollmentCreate(...args),
    },
    artwork: { findUnique: (...args: unknown[]) => artworkFindUnique(...args) },
    promotionSelectedWork: {
      findUnique: (...args: unknown[]) => promotionSelectedWorkFindUnique(...args),
      findFirst: (...args: unknown[]) => promotionSelectedWorkFindFirst(...args),
      create: (...args: unknown[]) => promotionSelectedWorkCreate(...args),
    },
  },
}));

import { createEnrollment, PromotionError, selectArtwork } from "@/lib/promotion/store";

describe("promotion store", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("rejects a duplicate artist enrollment", async () => {
    artistProfileFindUnique.mockResolvedValue({ id: "profile-1", artistEntity: null });
    promotionEnrollmentFindUnique.mockResolvedValue({ id: "existing" });

    await expect(createEnrollment({ artistId: "1wh13", status: "draft" })).rejects.toMatchObject({
      message: "already_enrolled",
      status: 409,
    });
    expect(promotionEnrollmentCreate).not.toHaveBeenCalled();
  });

  it("creates one enrollment for a registered artist", async () => {
    artistProfileFindUnique.mockResolvedValue({ id: "profile-1", artistEntity: { id: "entity-1" } });
    promotionEnrollmentFindUnique.mockResolvedValue(null);
    promotionEnrollmentCreate.mockResolvedValue({ id: "enroll-1" });

    await createEnrollment({ artistId: "1wh13", status: "draft" });
    expect(promotionEnrollmentCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          artistProfileId: "profile-1",
          artistEntityId: "entity-1",
          provenance: "OPERATOR_RECORDED",
        }),
      }),
    );
  });

  it("blocks selecting another artist's artwork", async () => {
    promotionEnrollmentFindUnique.mockResolvedValue({ id: "enroll-1", artistProfileId: "profile-1" });
    artworkFindUnique.mockResolvedValue({ id: "work-9", artistId: "profile-2", isPublic: true });

    await expect(selectArtwork("enroll-1", "work-9")).rejects.toBeInstanceOf(PromotionError);
    await expect(selectArtwork("enroll-1", "work-9")).rejects.toMatchObject({
      message: "artwork_not_owned",
      status: 403,
    });
    expect(promotionSelectedWorkCreate).not.toHaveBeenCalled();
  });

  it("blocks selecting a private work", async () => {
    promotionEnrollmentFindUnique.mockResolvedValue({ id: "enroll-1", artistProfileId: "profile-1" });
    artworkFindUnique.mockResolvedValue({ id: "work-2", artistId: "profile-1", isPublic: false });

    await expect(selectArtwork("enroll-1", "work-2")).rejects.toMatchObject({
      message: "artwork_not_public",
      status: 400,
    });
    expect(promotionSelectedWorkCreate).not.toHaveBeenCalled();
  });

  it("selects a public work owned by the enrolled artist", async () => {
    promotionEnrollmentFindUnique.mockResolvedValue({ id: "enroll-1", artistProfileId: "profile-1" });
    artworkFindUnique.mockResolvedValue({ id: "work-1", artistId: "profile-1", isPublic: true });
    promotionSelectedWorkFindUnique.mockResolvedValue(null);
    promotionSelectedWorkFindFirst.mockResolvedValue(null);
    promotionSelectedWorkCreate.mockResolvedValue({ id: "sel-1", artworkId: "work-1" });

    const selected = await selectArtwork("enroll-1", "work-1");
    expect(selected.artworkId).toBe("work-1");
    expect(promotionSelectedWorkCreate).toHaveBeenCalled();
  });
});
