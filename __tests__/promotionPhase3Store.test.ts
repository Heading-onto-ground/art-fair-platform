import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { draftFingerprint } from "@/lib/promotion/policy";

const enrollmentFindUnique = vi.fn();
const galleryFindFirst = vi.fn();
const galleryFindMany = vi.fn();
const galleryUpdate = vi.fn();
const artworkFindUnique = vi.fn();
const selectedFindUnique = vi.fn();
const draftCreate = vi.fn();
const draftFindFirst = vi.fn();
const draftUpdate = vi.fn();
const eventFindMany = vi.fn();
const eventFindUnique = vi.fn();
const eventCreate = vi.fn();
const resolveGallerySource = vi.fn();
const refreshContactBlocked = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    promotionEnrollment: { findUnique: (...args: unknown[]) => enrollmentFindUnique(...args) },
    promotionGalleryTarget: {
      findFirst: (...args: unknown[]) => galleryFindFirst(...args),
      findMany: (...args: unknown[]) => galleryFindMany(...args),
      update: (...args: unknown[]) => galleryUpdate(...args),
    },
    artwork: { findUnique: (...args: unknown[]) => artworkFindUnique(...args) },
    promotionSelectedWork: { findUnique: (...args: unknown[]) => selectedFindUnique(...args) },
    promotionContactDraft: {
      create: (...args: unknown[]) => draftCreate(...args),
      findFirst: (...args: unknown[]) => draftFindFirst(...args),
      update: (...args: unknown[]) => draftUpdate(...args),
      findMany: vi.fn(),
    },
    promotionContactEvent: {
      findMany: (...args: unknown[]) => eventFindMany(...args),
      findUnique: (...args: unknown[]) => eventFindUnique(...args),
      create: (...args: unknown[]) => eventCreate(...args),
    },
  },
}));

vi.mock("@/lib/promotion/galleryLookup", () => ({
  resolveGallerySource: (...args: unknown[]) => resolveGallerySource(...args),
  refreshContactBlocked: (...args: unknown[]) => refreshContactBlocked(...args),
}));

import { createContactDraft, recordContactEvent, updateContactDraft } from "@/lib/promotion/contactStore";

const activeEnrollment = {
  id: "enroll-1",
  status: "active",
  consentAt: new Date("2026-12-25T00:00:00.000Z"),
  artistProfileId: "profile-1",
  artistProfile: { artistId: "1wh13" },
};

const selectedGallery = {
  id: "gal-1",
  enrollmentId: "enroll-1",
  sourceType: "gallery_profile",
  sourceId: "preview-gallery-mxrwa8wy",
  officialContact: "info@preview.gallery",
  status: "selected",
  contactBlocked: false,
  contactReady: true,
  introductionReason: "program fit",
  fitRationale: "shows related work",
};

function approvedDraft(overrides: Record<string, unknown> = {}) {
  const draft = {
    id: "draft-1",
    enrollmentId: "enroll-1",
    galleryTargetId: "gal-1",
    artworkId: "work-1",
    channel: "email",
    recipient: "info@preview.gallery",
    subject: "Introduction",
    body: "Hello gallery",
    portfolioUrl: "https://rob-roleofbridge.com/artist/public/1wh13",
    status: "approved",
    approvedFingerprint: "",
    version: 1,
    galleryTarget: selectedGallery,
    artwork: { isPublic: true, artistId: "profile-1" },
    ...overrides,
  };
  draft.approvedFingerprint = draftFingerprint({
    channel: String(draft.channel),
    recipient: String(draft.recipient),
    subject: String(draft.subject),
    body: String(draft.body),
    artworkId: String(draft.artworkId),
    galleryTargetId: String(draft.galleryTargetId),
    portfolioUrl: String(draft.portfolioUrl),
  });
  return draft;
}

describe("promotion phase 3 store", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    enrollmentFindUnique.mockResolvedValue(activeEnrollment);
    galleryFindFirst.mockResolvedValue(selectedGallery);
    resolveGallerySource.mockResolvedValue({ contactBlocked: false, officialContact: "info@preview.gallery" });
    refreshContactBlocked.mockResolvedValue(false);
    artworkFindUnique.mockResolvedValue({ id: "work-1", artistId: "profile-1", isPublic: true });
    selectedFindUnique.mockResolvedValue({ id: "sel-1" });
  });

  it("creates a gallery-specific draft for a public selected work", async () => {
    draftCreate.mockResolvedValue({ id: "draft-1" });
    await createContactDraft("enroll-1", {
      galleryTargetId: "gal-1",
      artworkId: "work-1",
      channel: "email",
      recipient: "info@preview.gallery",
      subject: "Introduction",
      body: "Hello gallery",
    });
    expect(draftCreate).toHaveBeenCalled();
  });

  it("blocks a draft linked to another artist's work", async () => {
    artworkFindUnique.mockResolvedValue({ id: "work-9", artistId: "profile-2", isPublic: true });
    selectedFindUnique.mockResolvedValue({ id: "sel-9" });
    await expect(
      createContactDraft("enroll-1", {
        galleryTargetId: "gal-1",
        artworkId: "work-9",
        body: "Hello",
      }),
    ).rejects.toMatchObject({ message: "artwork_not_owned", status: 403 });
    expect(draftCreate).not.toHaveBeenCalled();
  });

  it("blocks a draft for a private work", async () => {
    artworkFindUnique.mockResolvedValue({ id: "work-2", artistId: "profile-1", isPublic: false });
    selectedFindUnique.mockResolvedValue({ id: "sel-2" });
    await expect(
      createContactDraft("enroll-1", {
        galleryTargetId: "gal-1",
        artworkId: "work-2",
        body: "Hello",
      }),
    ).rejects.toMatchObject({ message: "artwork_not_public", status: 400 });
  });

  it("blocks new contact after enrollment ends or consent is withdrawn", async () => {
    enrollmentFindUnique.mockResolvedValue({ ...activeEnrollment, status: "ended" });
    await expect(
      createContactDraft("enroll-1", { galleryTargetId: "gal-1", artworkId: "work-1", body: "Hello" }),
    ).rejects.toMatchObject({ message: "enrollment_ended", status: 409 });

    enrollmentFindUnique.mockResolvedValue({ ...activeEnrollment, consentAt: null });
    await expect(
      createContactDraft("enroll-1", { galleryTargetId: "gal-1", artworkId: "work-1", body: "Hello" }),
    ).rejects.toMatchObject({ message: "consent_withdrawn", status: 409 });
  });

  it("blocks contact to an unsubscribed or blocked gallery", async () => {
    resolveGallerySource.mockResolvedValue({ contactBlocked: true, officialContact: "info@preview.gallery" });
    refreshContactBlocked.mockResolvedValue(true);
    await expect(
      createContactDraft("enroll-1", { galleryTargetId: "gal-1", artworkId: "work-1", body: "Hello" }),
    ).rejects.toMatchObject({ message: "gallery_contact_blocked", status: 409 });
    expect(draftCreate).not.toHaveBeenCalled();
  });

  it("refuses a send record for an unapproved draft", async () => {
    draftFindFirst.mockResolvedValue(approvedDraft({ status: "review", approvedFingerprint: null }));
    await expect(
      recordContactEvent("enroll-1", { draftId: "draft-1", result: "sent" }, "admin@rob-roleofbridge.com"),
    ).rejects.toMatchObject({ message: "draft_not_approved", status: 409 });
    expect(eventCreate).not.toHaveBeenCalled();
  });

  it("refuses a send record after the approved body changed", async () => {
    const draft = approvedDraft();
    draftFindFirst.mockResolvedValue({ ...draft, body: "Edited after approval" });
    await expect(
      recordContactEvent("enroll-1", { draftId: "draft-1", result: "sent" }, "admin@rob-roleofbridge.com"),
    ).rejects.toMatchObject({ message: "draft_needs_reapproval", status: 409 });
    expect(eventCreate).not.toHaveBeenCalled();
  });

  it("records a manual send for an approved draft and rejects duplicates", async () => {
    draftFindFirst.mockResolvedValue(approvedDraft());
    eventFindUnique.mockResolvedValue(null);
    eventCreate.mockResolvedValue({ id: "event-1" });
    await recordContactEvent("enroll-1", { draftId: "draft-1", result: "sent" }, "admin@rob-roleofbridge.com");
    expect(eventCreate).toHaveBeenCalled();

    eventFindUnique.mockResolvedValue({ id: "event-1" });
    await expect(
      recordContactEvent("enroll-1", { draftId: "draft-1", result: "sent" }, "admin@rob-roleofbridge.com"),
    ).rejects.toMatchObject({ message: "duplicate_contact", status: 409 });
  });

  it("clears approval when an approved draft is edited", async () => {
    draftFindFirst.mockResolvedValue(approvedDraft());
    draftUpdate.mockResolvedValue({ id: "draft-1", status: "review" });
    await updateContactDraft("enroll-1", "draft-1", { body: "Revised introduction" }, "admin@rob-roleofbridge.com");
    expect(draftUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "review",
          approvedFingerprint: null,
          version: 2,
        }),
      }),
    );
  });

  it("keeps promotion contact separate from automatic outreach", () => {
    const files = [
      "lib/promotion/contactStore.ts",
      "app/api/admin/promotion/enrollments/[id]/contacts/route.ts",
      "app/api/admin/promotion/enrollments/[id]/contacts/[draftId]/route.ts",
      "app/admin/promotion/[id]/page.tsx",
    ];
    for (const file of files) {
      const source = readFileSync(resolve(file), "utf8");
      expect(source).not.toContain("lib/outreach");
      expect(source).not.toContain("sendMail");
      expect(source).not.toContain("gallery-outreach-emails");
      expect(source).not.toMatch(/auto[- ]?send/i);
    }
    const desk = readFileSync(resolve("app/admin/promotion/[id]/page.tsx"), "utf8");
    expect(desk).toContain("does not record a send");
    expect(desk).not.toContain("mailto:");
  });
});
