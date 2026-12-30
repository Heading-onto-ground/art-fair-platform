import { beforeEach, describe, expect, it, vi } from "vitest";

const enrollmentFindUnique = vi.fn();
const artworkFindUnique = vi.fn();
const selectedFindUnique = vi.fn();
const contentCreate = vi.fn();
const contentFindMany = vi.fn();
const galleryFindUnique = vi.fn();
const galleryCreate = vi.fn();
const galleryFindUniqueOrThrow = vi.fn();
const galleryWorkDeleteMany = vi.fn();
const galleryWorkCreateMany = vi.fn();
const resolveGallerySource = vi.fn();
const refreshContactBlocked = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    promotionEnrollment: { findUnique: (...args: unknown[]) => enrollmentFindUnique(...args) },
    artwork: { findUnique: (...args: unknown[]) => artworkFindUnique(...args) },
    promotionSelectedWork: { findUnique: (...args: unknown[]) => selectedFindUnique(...args) },
    promotionContentItem: {
      create: (...args: unknown[]) => contentCreate(...args),
      findMany: (...args: unknown[]) => contentFindMany(...args),
    },
    promotionGalleryTarget: {
      findUnique: (...args: unknown[]) => galleryFindUnique(...args),
      create: (...args: unknown[]) => galleryCreate(...args),
      findUniqueOrThrow: (...args: unknown[]) => galleryFindUniqueOrThrow(...args),
    },
    promotionGalleryTargetWork: {
      deleteMany: (...args: unknown[]) => galleryWorkDeleteMany(...args),
      createMany: (...args: unknown[]) => galleryWorkCreateMany(...args),
    },
  },
}));

vi.mock("@/lib/promotion/galleryLookup", () => ({
  resolveGallerySource: (...args: unknown[]) => resolveGallerySource(...args),
  refreshContactBlocked: (...args: unknown[]) => refreshContactBlocked(...args),
}));

import { createContentItem } from "@/lib/promotion/contentStore";
import { createGalleryTarget } from "@/lib/promotion/galleryStore";

describe("promotion phase 2 store", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    enrollmentFindUnique.mockResolvedValue({ id: "enroll-1", artistProfileId: "profile-1" });
  });

  it("blocks content linked to another artist's work", async () => {
    artworkFindUnique.mockResolvedValue({ id: "work-9", artistId: "profile-2", isPublic: true });
    selectedFindUnique.mockResolvedValue({ id: "sel-9" });

    await expect(
      createContentItem("enroll-1", { title: "Reel", contentType: "reel", artworkId: "work-9" }),
    ).rejects.toMatchObject({ message: "artwork_not_owned", status: 403 });
    expect(contentCreate).not.toHaveBeenCalled();
  });

  it("blocks content linked to a withdrawn work", async () => {
    artworkFindUnique.mockResolvedValue({ id: "work-2", artistId: "profile-1", isPublic: false });
    selectedFindUnique.mockResolvedValue({ id: "sel-2" });

    await expect(
      createContentItem("enroll-1", { title: "Carousel", contentType: "carousel", artworkId: "work-2" }),
    ).rejects.toMatchObject({ message: "artwork_not_public", status: 400 });
    expect(contentCreate).not.toHaveBeenCalled();
  });

  it("records planned content for a selected public work", async () => {
    artworkFindUnique.mockResolvedValue({ id: "work-1", artistId: "profile-1", isPublic: true });
    selectedFindUnique.mockResolvedValue({ id: "sel-1" });
    contentCreate.mockResolvedValue({ id: "content-1" });

    await createContentItem("enroll-1", {
      title: "Artist spotlight",
      contentType: "artist_spotlight",
      artworkId: "work-1",
      productionMinutes: 40,
      productionCost: 0,
    });
    expect(contentCreate).toHaveBeenCalled();
  });

  it("rejects a gallery candidate without an existing source record", async () => {
    resolveGallerySource.mockResolvedValue(null);
    await expect(
      createGalleryTarget("enroll-1", { sourceType: "directory", sourceId: "missing" }),
    ).rejects.toMatchObject({ message: "gallery_source_not_found", status: 404 });
    expect(galleryCreate).not.toHaveBeenCalled();
  });

  it("blocks selecting a gallery whose contact is unsubscribed or blocked", async () => {
    resolveGallerySource.mockResolvedValue({
      sourceType: "directory",
      sourceId: "gal-1",
      galleryName: "Example",
      country: "FR",
      city: "Paris",
      website: "https://example.gallery",
      officialContact: "info@example.gallery",
      exhibitionFocus: "painting",
      contactBlocked: true,
    });
    galleryFindUnique.mockResolvedValue(null);
    refreshContactBlocked.mockResolvedValue(true);

    await expect(
      createGalleryTarget("enroll-1", {
        sourceType: "directory",
        sourceId: "gal-1",
        status: "selected",
        introductionReason: "program fit",
        fitRationale: "shows related painting",
      }),
    ).rejects.toMatchObject({ message: "gallery_contact_blocked", status: 403 });
    expect(galleryCreate).not.toHaveBeenCalled();
  });
});
