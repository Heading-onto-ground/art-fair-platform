import { prisma as untypedPrisma } from "@/lib/prisma";
import type { PrismaClient } from "@prisma/client";
import { sanitizeEmail, sanitizeText, sanitizeUrl } from "@/lib/sanitize";
import {
  contactSendRecordError,
  draftApprovalError,
  draftFingerprint,
  enrollmentContactBlockError,
  isContactChannel,
  isContactDraftStatus,
  isContactEventResult,
  parseOptionalDate,
  type ContactChannel,
  type ContactDraftStatus,
  type ContactEventResult,
  type GallerySourceType,
} from "@/lib/promotion/policy";
import { PromotionError } from "@/lib/promotion/store";
import { requireUsablePromotionArtwork } from "@/lib/promotion/artworkUse";
import { refreshContactBlocked, resolveGallerySource } from "@/lib/promotion/galleryLookup";

const prisma = untypedPrisma as PrismaClient;

const draftInclude = {
  galleryTarget: {
    select: {
      id: true,
      galleryName: true,
      sourceType: true,
      sourceId: true,
      officialContact: true,
      status: true,
      contactBlocked: true,
      introductionReason: true,
      fitRationale: true,
    },
  },
  artwork: { select: { id: true, title: true, caption: true, isPublic: true, inPortfolio: true } },
} as const;

const eventInclude = {
  galleryTarget: {
    select: { id: true, galleryName: true, sourceType: true, sourceId: true },
  },
  artwork: { select: { id: true, title: true, caption: true, isPublic: true } },
  draft: { select: { id: true, version: true, subject: true, status: true } },
} as const;

function defaultPortfolioUrl(artistId: string) {
  const origin = (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || "https://rob-roleofbridge.com").replace(/\/$/, "");
  return `${origin}/artist/public/${artistId}`;
}

async function requireEnrollment(enrollmentId: string) {
  const enrollment = await prisma.promotionEnrollment.findUnique({
    where: { id: enrollmentId },
    select: {
      id: true,
      status: true,
      consentAt: true,
      artistProfileId: true,
      artistProfile: { select: { artistId: true } },
    },
  });
  if (!enrollment) throw new PromotionError("not_found", 404);
  return enrollment;
}

function requireNewContactAllowed(enrollment: { status: string; consentAt: Date | null }) {
  const blocked = enrollmentContactBlockError(enrollment);
  if (blocked) throw new PromotionError(blocked, 409);
}

async function loadGalleryTarget(enrollmentId: string, galleryTargetId: string) {
  const gallery = await prisma.promotionGalleryTarget.findFirst({
    where: { id: galleryTargetId, enrollmentId },
  });
  if (!gallery) throw new PromotionError("gallery_not_found", 404);
  return gallery;
}

async function liveGalleryBlocked(gallery: {
  id: string;
  sourceType: string;
  sourceId: string;
  officialContact: string | null;
  contactBlocked: boolean;
  contactReady: boolean;
}) {
  const source = await resolveGallerySource(gallery.sourceType as GallerySourceType, gallery.sourceId);
  const blocked =
    Boolean(source?.contactBlocked) ||
    (await refreshContactBlocked(gallery.officialContact || source?.officialContact || null, gallery.sourceId));
  if (blocked !== gallery.contactBlocked || (blocked && gallery.contactReady)) {
    await prisma.promotionGalleryTarget.update({
      where: { id: gallery.id },
      data: { contactBlocked: blocked, contactReady: blocked ? false : gallery.contactReady },
    });
  }
  return blocked;
}

function fingerprintOf(draft: {
  channel: string;
  recipient: string | null;
  subject: string | null;
  body: string;
  artworkId: string | null;
  galleryTargetId: string;
  portfolioUrl: string | null;
}) {
  return draftFingerprint(draft);
}

async function priorContactsForInstitution(sourceType: string, sourceId: string) {
  const targets = await prisma.promotionGalleryTarget.findMany({
    where: { sourceType, sourceId },
    select: { id: true },
  });
  if (targets.length === 0) return [];
  return prisma.promotionContactEvent.findMany({
    where: { galleryTargetId: { in: targets.map((item) => item.id) } },
    orderBy: { sentAt: "desc" },
    include: eventInclude,
  });
}

export async function listContactDrafts(enrollmentId: string) {
  await requireEnrollment(enrollmentId);
  return prisma.promotionContactDraft.findMany({
    where: { enrollmentId },
    orderBy: { updatedAt: "desc" },
    include: draftInclude,
  });
}

export async function listContactEvents(enrollmentId: string) {
  await requireEnrollment(enrollmentId);
  return prisma.promotionContactEvent.findMany({
    where: { enrollmentId },
    orderBy: { sentAt: "desc" },
    include: eventInclude,
  });
}

export async function listContactDesk(enrollmentId: string) {
  const enrollment = await requireEnrollment(enrollmentId);
  const [drafts, events, galleries] = await Promise.all([
    listContactDrafts(enrollmentId),
    listContactEvents(enrollmentId),
    prisma.promotionGalleryTarget.findMany({
      where: { enrollmentId },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        galleryName: true,
        status: true,
        contactBlocked: true,
        officialContact: true,
        sourceType: true,
        sourceId: true,
        introductionReason: true,
        fitRationale: true,
      },
    }),
  ]);

  const priorByGallery: Record<string, Awaited<ReturnType<typeof priorContactsForInstitution>>> = {};
  for (const gallery of galleries) {
    priorByGallery[gallery.id] = await priorContactsForInstitution(gallery.sourceType, gallery.sourceId);
  }

  return {
    enrollmentBlock: enrollmentContactBlockError(enrollment),
    drafts,
    events,
    galleries,
    priorByGallery,
    followUps: events.filter((item) => item.followUpAt),
  };
}

export async function createContactDraft(enrollmentId: string, input: Record<string, unknown>) {
  const enrollment = await requireEnrollment(enrollmentId);
  requireNewContactAllowed(enrollment);

  const galleryTargetId = sanitizeText(String(input.galleryTargetId || ""), 64);
  if (!galleryTargetId) throw new PromotionError("gallery_target_required", 400);
  const gallery = await loadGalleryTarget(enrollmentId, galleryTargetId);
  if (await liveGalleryBlocked(gallery)) throw new PromotionError("gallery_contact_blocked", 409);

  const artworkId = sanitizeText(String(input.artworkId || ""), 64) || null;
  if (!artworkId) throw new PromotionError("artwork_required", 400);
  await requireUsablePromotionArtwork(enrollmentId, artworkId);

  const channelRaw = sanitizeText(String(input.channel || "email"), 40) || "email";
  if (!isContactChannel(channelRaw)) throw new PromotionError("invalid_channel", 400);
  const channel: ContactChannel = channelRaw;

  const body = sanitizeText(String(input.body || ""), 8000);
  if (!body) throw new PromotionError("body_required", 400);

  const recipientRaw = sanitizeText(String(input.recipient || gallery.officialContact || ""), 254);
  const recipient = channel === "email" ? sanitizeEmail(recipientRaw) || recipientRaw || null : recipientRaw || null;
  const portfolioUrl = sanitizeUrl(String(input.portfolioUrl || "")) || defaultPortfolioUrl(enrollment.artistProfile.artistId);

  return prisma.promotionContactDraft.create({
    data: {
      enrollmentId,
      galleryTargetId: gallery.id,
      artworkId,
      introductionReason: sanitizeText(String(input.introductionReason || gallery.introductionReason || ""), 2000) || null,
      fitRationale: sanitizeText(String(input.fitRationale || gallery.fitRationale || ""), 2000) || null,
      channel,
      recipient,
      language: sanitizeText(String(input.language || "en"), 12) || "en",
      subject: sanitizeText(String(input.subject || ""), 200) || null,
      body,
      portfolioUrl,
      artistConsentConfirmed: input.artistConsentConfirmed === true,
      consentScopeNote: sanitizeText(String(input.consentScopeNote || ""), 1000) || null,
    },
    include: draftInclude,
  });
}

const CONTENT_KEYS = [
  "galleryTargetId",
  "artworkId",
  "introductionReason",
  "fitRationale",
  "channel",
  "recipient",
  "language",
  "subject",
  "body",
  "portfolioUrl",
  "artistConsentConfirmed",
  "consentScopeNote",
] as const;

export async function updateContactDraft(
  enrollmentId: string,
  draftId: string,
  input: Record<string, unknown>,
  reviewerEmail: string,
) {
  const enrollment = await requireEnrollment(enrollmentId);
  const existing = await prisma.promotionContactDraft.findFirst({
    where: { id: draftId, enrollmentId },
    include: { galleryTarget: true },
  });
  if (!existing) throw new PromotionError("not_found", 404);

  const data: Record<string, unknown> = {};
  const contentChanged = CONTENT_KEYS.some((key) => key in input);

  if ("galleryTargetId" in input) {
    const galleryTargetId = sanitizeText(String(input.galleryTargetId || ""), 64);
    if (!galleryTargetId) throw new PromotionError("gallery_target_required", 400);
    const gallery = await loadGalleryTarget(enrollmentId, galleryTargetId);
    if (await liveGalleryBlocked(gallery)) throw new PromotionError("gallery_contact_blocked", 409);
    data.galleryTargetId = gallery.id;
  }
  if ("artworkId" in input) {
    const artworkId = sanitizeText(String(input.artworkId || ""), 64) || null;
    if (!artworkId) throw new PromotionError("artwork_required", 400);
    await requireUsablePromotionArtwork(enrollmentId, artworkId);
    data.artworkId = artworkId;
  }
  if ("channel" in input) {
    const channel = sanitizeText(String(input.channel || ""), 40);
    if (!isContactChannel(channel)) throw new PromotionError("invalid_channel", 400);
    data.channel = channel;
  }
  if ("introductionReason" in input) data.introductionReason = sanitizeText(String(input.introductionReason || ""), 2000) || null;
  if ("fitRationale" in input) data.fitRationale = sanitizeText(String(input.fitRationale || ""), 2000) || null;
  if ("recipient" in input) {
    const channel = String(data.channel || existing.channel);
    const recipientRaw = sanitizeText(String(input.recipient || ""), 254);
    data.recipient = channel === "email" ? sanitizeEmail(recipientRaw) || recipientRaw || null : recipientRaw || null;
  }
  if ("language" in input) data.language = sanitizeText(String(input.language || "en"), 12) || "en";
  if ("subject" in input) data.subject = sanitizeText(String(input.subject || ""), 200) || null;
  if ("body" in input) {
    const body = sanitizeText(String(input.body || ""), 8000);
    if (!body) throw new PromotionError("body_required", 400);
    data.body = body;
  }
  if ("portfolioUrl" in input) data.portfolioUrl = sanitizeUrl(String(input.portfolioUrl || "")) || null;
  if ("artistConsentConfirmed" in input) data.artistConsentConfirmed = input.artistConsentConfirmed === true;
  if ("consentScopeNote" in input) data.consentScopeNote = sanitizeText(String(input.consentScopeNote || ""), 1000) || null;

  if ("status" in input) {
    const statusRaw = sanitizeText(String(input.status || ""), 40);
    if (!isContactDraftStatus(statusRaw)) throw new PromotionError("invalid_status", 400);
    const status: ContactDraftStatus = statusRaw;

    if (status === "approved") {
      requireNewContactAllowed(enrollment);
      const galleryId = String(data.galleryTargetId || existing.galleryTargetId);
      const gallery = await loadGalleryTarget(enrollmentId, galleryId);
      const blocked = await liveGalleryBlocked(gallery);
      const artworkId = (data.artworkId as string | null | undefined) ?? existing.artworkId;
      if (!artworkId) throw new PromotionError("artwork_required", 400);
      await requireUsablePromotionArtwork(enrollmentId, artworkId);
      const approvalError = draftApprovalError({
        artistConsentConfirmed: ("artistConsentConfirmed" in data
          ? Boolean(data.artistConsentConfirmed)
          : existing.artistConsentConfirmed),
        recipient: ("recipient" in data ? (data.recipient as string | null) : existing.recipient),
        body: ("body" in data ? (data.body as string | null) : existing.body),
        gallerySelected: gallery.status === "selected",
        galleryBlocked: blocked,
      });
      if (approvalError) throw new PromotionError(approvalError, 409);
      data.status = "approved";
      data.reviewedBy = reviewerEmail;
      data.approvedAt = new Date();
      data.rejectedReason = null;
      data.approvedFingerprint = fingerprintOf({
        channel: String(data.channel || existing.channel),
        recipient: ("recipient" in data ? (data.recipient as string | null) : existing.recipient),
        subject: ("subject" in data ? (data.subject as string | null) : existing.subject),
        body: String(data.body || existing.body),
        artworkId,
        galleryTargetId: galleryId,
        portfolioUrl: ("portfolioUrl" in data ? (data.portfolioUrl as string | null) : existing.portfolioUrl),
      });
    } else if (status === "rejected") {
      data.status = "rejected";
      data.reviewedBy = reviewerEmail;
      data.approvedAt = null;
      data.approvedFingerprint = null;
      data.rejectedReason = sanitizeText(String(input.rejectedReason || ""), 1000) || null;
    } else {
      if (status === "review") requireNewContactAllowed(enrollment);
      data.status = status;
    }
  }

  if (existing.status === "approved" && contentChanged && data.status !== "approved") {
    data.status = "review";
    data.approvedAt = null;
    data.approvedFingerprint = null;
    data.version = existing.version + 1;
  }

  if (Object.keys(data).length === 0) throw new PromotionError("empty_patch", 400);

  return prisma.promotionContactDraft.update({
    where: { id: existing.id },
    data: data as never,
    include: draftInclude,
  });
}

export async function recordContactEvent(
  enrollmentId: string,
  input: Record<string, unknown>,
  operatorEmail: string,
) {
  const enrollment = await requireEnrollment(enrollmentId);
  const draftId = sanitizeText(String(input.draftId || ""), 64);
  if (!draftId) throw new PromotionError("draft_required", 400);

  const draft = await prisma.promotionContactDraft.findFirst({
    where: { id: draftId, enrollmentId },
    include: { galleryTarget: true, artwork: { select: { isPublic: true, artistId: true } } },
  });
  if (!draft) throw new PromotionError("not_found", 404);

  const blocked = await liveGalleryBlocked(draft.galleryTarget);
  if (draft.artworkId) {
    await requireUsablePromotionArtwork(enrollmentId, draft.artworkId);
  }

  const sendError = contactSendRecordError({
    draftStatus: draft.status,
    currentFingerprint: fingerprintOf(draft),
    approvedFingerprint: draft.approvedFingerprint,
    enrollmentBlock: enrollmentContactBlockError(enrollment),
    galleryBlocked: blocked,
    artworkPublic: draft.artworkId ? Boolean(draft.artwork?.isPublic) : null,
  });
  if (sendError) throw new PromotionError(sendError, 409);

  const resultRaw = sanitizeText(String(input.result || "sent"), 20) || "sent";
  if (!isContactEventResult(resultRaw)) throw new PromotionError("invalid_result", 400);
  const result: ContactEventResult = resultRaw;

  const channelRaw = sanitizeText(String(input.channel || draft.channel), 40) || draft.channel;
  if (!isContactChannel(channelRaw)) throw new PromotionError("invalid_channel", 400);
  const recipientRaw = sanitizeText(String(input.recipient || draft.recipient || ""), 254);
  const recipient = channelRaw === "email" ? sanitizeEmail(recipientRaw) || recipientRaw : recipientRaw;
  if (!recipient) throw new PromotionError("recipient_required", 400);
  if (channelRaw !== draft.channel || recipient !== draft.recipient) {
    throw new PromotionError("draft_needs_reapproval", 409);
  }

  const sentAt = input.sentAt === undefined || input.sentAt === null || input.sentAt === "" ? new Date() : parseOptionalDate(input.sentAt);
  if (!(sentAt instanceof Date)) throw new PromotionError("invalid_sent_at", 400);
  const followUpAt =
    input.followUpAt === undefined || input.followUpAt === null || input.followUpAt === ""
      ? null
      : parseOptionalDate(input.followUpAt);
  if (input.followUpAt && !(followUpAt instanceof Date)) throw new PromotionError("invalid_follow_up_at", 400);

  const duplicate = await prisma.promotionContactEvent.findUnique({
    where: {
      draftId_draftVersion_result: {
        draftId: draft.id,
        draftVersion: draft.version,
        result,
      },
    },
    select: { id: true },
  });
  if (duplicate) throw new PromotionError("duplicate_contact", 409);

  try {
    return await prisma.promotionContactEvent.create({
      data: {
        enrollmentId,
        draftId: draft.id,
        galleryTargetId: draft.galleryTargetId,
        artworkId: draft.artworkId,
        draftVersion: draft.version,
        channel: channelRaw,
        recipient,
        sentAt,
        operatorEmail,
        result,
        followUpAt: followUpAt instanceof Date ? followUpAt : null,
        notes: sanitizeText(String(input.notes || ""), 2000) || null,
      },
      include: eventInclude,
    });
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? String((error as { code?: string }).code) : "";
    if (code === "P2002") throw new PromotionError("duplicate_contact", 409);
    throw error;
  }
}

export { priorContactsForInstitution };
