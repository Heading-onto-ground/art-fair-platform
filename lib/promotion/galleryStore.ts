import { prisma as untypedPrisma } from "@/lib/prisma";
import type { PrismaClient } from "@prisma/client";
import { sanitizeEmail, sanitizeText, sanitizeUrl } from "@/lib/sanitize";
import {
  galleryTargetStatusError,
  isGallerySourceType,
  isGalleryTargetStatus,
  isPromotionProvenance,
  parseOptionalDate,
  publicFactError,
  verifiedContactError,
  type GalleryTargetStatus,
  type PromotionProvenance,
} from "@/lib/promotion/policy";
import { PromotionError } from "@/lib/promotion/store";
import { requireUsablePromotionArtwork } from "@/lib/promotion/artworkUse";
import { refreshContactBlocked, resolveGallerySource } from "@/lib/promotion/galleryLookup";

const prisma = untypedPrisma as PrismaClient;

const targetInclude = {
  artwork: { select: { id: true, title: true, caption: true, isPublic: true } },
  interestWorks: {
    include: { artwork: { select: { id: true, title: true, caption: true, isPublic: true } } },
  },
} as const;

function parseProvenance(value: unknown, fallback: PromotionProvenance = "OPERATOR_RECORDED"): PromotionProvenance {
  const raw = String(value || fallback).trim();
  if (!isPromotionProvenance(raw)) throw new PromotionError("invalid_provenance", 400);
  return raw;
}

async function requireEnrollment(enrollmentId: string) {
  const enrollment = await prisma.promotionEnrollment.findUnique({
    where: { id: enrollmentId },
    select: { id: true },
  });
  if (!enrollment) throw new PromotionError("not_found", 404);
  return enrollment;
}

async function syncInterestWorks(enrollmentId: string, targetId: string, artworkIds: unknown) {
  if (!Array.isArray(artworkIds)) return;
  const uniqueIds = [...new Set(artworkIds.map((id) => sanitizeText(String(id || ""), 64)).filter(Boolean))];
  for (const artworkId of uniqueIds) {
    await requireUsablePromotionArtwork(enrollmentId, artworkId);
  }
  await prisma.promotionGalleryTargetWork.deleteMany({ where: { targetId } });
  if (uniqueIds.length === 0) return;
  await prisma.promotionGalleryTargetWork.createMany({
    data: uniqueIds.map((artworkId) => ({ targetId, artworkId })),
  });
}

export async function listGalleryTargets(enrollmentId: string) {
  await requireEnrollment(enrollmentId);
  const rows = await prisma.promotionGalleryTarget.findMany({
    where: { enrollmentId },
    orderBy: [{ updatedAt: "desc" }],
    include: targetInclude,
  });

  const refreshed = [];
  for (const row of rows) {
    const source = await resolveGallerySource(row.sourceType as "directory" | "gallery_profile" | "space", row.sourceId);
    const blocked =
      Boolean(source?.contactBlocked) || (await refreshContactBlocked(row.officialContact || source?.officialContact || null, row.sourceId));
    if (blocked !== row.contactBlocked || (blocked && row.contactReady)) {
      const updated = await prisma.promotionGalleryTarget.update({
        where: { id: row.id },
        data: {
          contactBlocked: blocked,
          contactReady: blocked ? false : row.contactReady,
        },
        include: targetInclude,
      });
      refreshed.push(updated);
    } else {
      refreshed.push(row);
    }
  }
  return refreshed;
}

export async function createGalleryTarget(enrollmentId: string, input: Record<string, unknown>) {
  await requireEnrollment(enrollmentId);

  const sourceTypeRaw = String(input.sourceType || "").trim();
  if (!isGallerySourceType(sourceTypeRaw)) throw new PromotionError("invalid_source_type", 400);
  const sourceId = sanitizeText(String(input.sourceId || ""), 80);
  if (!sourceId) throw new PromotionError("source_id_required", 400);

  const source = await resolveGallerySource(sourceTypeRaw, sourceId);
  if (!source) throw new PromotionError("gallery_source_not_found", 404);

  const existing = await prisma.promotionGalleryTarget.findUnique({
    where: {
      enrollmentId_sourceType_sourceId: { enrollmentId, sourceType: sourceTypeRaw, sourceId },
    },
    select: { id: true },
  });
  if (existing) throw new PromotionError("already_targeted", 409);

  const statusRaw = String(input.status || "candidate").trim();
  if (!isGalleryTargetStatus(statusRaw)) throw new PromotionError("invalid_status", 400);
  const status: GalleryTargetStatus = statusRaw;

  const artworkId = sanitizeText(String(input.artworkId || ""), 64) || null;
  await requireUsablePromotionArtwork(enrollmentId, artworkId);

  const officialContactRaw = sanitizeText(String(input.officialContact || ""), 200) || null;
  const officialContact = officialContactRaw
    ? officialContactRaw.includes("@")
      ? sanitizeEmail(officialContactRaw) || officialContactRaw
      : officialContactRaw
    : null;
  const contactVerifiedAt = parseOptionalDate(input.contactVerifiedAt) ?? null;
  if (input.contactVerifiedAt && contactVerifiedAt === null) throw new PromotionError("invalid_contact_verified_at", 400);

  const provenance = parseProvenance(input.provenance);
  const sourceLinks = sanitizeText(String(input.sourceLinks || ""), 2000) || null;
  const factError = publicFactError(provenance, sourceLinks);
  if (factError) throw new PromotionError(factError, 400);

  const contactError = verifiedContactError(officialContact, contactVerifiedAt);
  if (contactError) throw new PromotionError(contactError, 400);

  const introductionReason = sanitizeText(String(input.introductionReason || ""), 2000) || null;
  const fitRationale = sanitizeText(String(input.fitRationale || ""), 2000) || null;
  const holdReason = sanitizeText(String(input.holdReason || ""), 1000) || null;
  const excludeReason = sanitizeText(String(input.excludeReason || ""), 1000) || null;
  const contactBlocked = source.contactBlocked || (await refreshContactBlocked(officialContact || source.officialContact, sourceId));
  const contactReady = Boolean(input.contactReady) && !contactBlocked;
  const statusError = galleryTargetStatusError({
    status,
    introductionReason,
    fitRationale,
    holdReason,
    excludeReason,
    contactReady,
    contactBlocked,
  });
  if (statusError) throw new PromotionError(statusError, contactBlocked && input.contactReady ? 403 : 400);
  if (contactBlocked && (status === "selected" || Boolean(input.contactReady))) {
    throw new PromotionError("gallery_contact_blocked", 403);
  }

  const researchedAt = parseOptionalDate(input.researchedAt) ?? new Date();
  if (input.researchedAt && researchedAt === null) throw new PromotionError("invalid_researched_at", 400);

  const created = await prisma.promotionGalleryTarget.create({
    data: {
      enrollmentId,
      artworkId,
      sourceType: sourceTypeRaw,
      sourceId,
      galleryName: source.galleryName,
      country: source.country,
      city: source.city,
      website: sanitizeUrl(String(input.website || source.website || "")) || source.website,
      officialContact,
      exhibitionFocus: sanitizeText(String(input.exhibitionFocus || source.exhibitionFocus || ""), 2000) || null,
      representedArtists: sanitizeText(String(input.representedArtists || ""), 2000) || null,
      introductionReason,
      fitRationale,
      sourceLinks,
      researchedAt,
      contactVerifiedAt,
      status,
      holdReason,
      excludeReason,
      contactReady,
      contactBlocked,
      provenance,
    },
  });

  await syncInterestWorks(enrollmentId, created.id, input.interestArtworkIds);
  return prisma.promotionGalleryTarget.findUniqueOrThrow({
    where: { id: created.id },
    include: targetInclude,
  });
}

export async function updateGalleryTarget(enrollmentId: string, targetId: string, input: Record<string, unknown>) {
  const current = await prisma.promotionGalleryTarget.findFirst({
    where: { id: targetId, enrollmentId },
  });
  if (!current) throw new PromotionError("not_found", 404);

  const statusRaw = input.status === undefined ? current.status : String(input.status || "").trim();
  if (!isGalleryTargetStatus(statusRaw)) throw new PromotionError("invalid_status", 400);

  const artworkId =
    input.artworkId === undefined ? current.artworkId : sanitizeText(String(input.artworkId || ""), 64) || null;
  if (artworkId !== current.artworkId) await requireUsablePromotionArtwork(enrollmentId, artworkId);

  const officialContact =
    input.officialContact === undefined
      ? current.officialContact
      : sanitizeText(String(input.officialContact || ""), 200) || null;
  const contactVerifiedAt =
    input.contactVerifiedAt === undefined ? current.contactVerifiedAt : parseOptionalDate(input.contactVerifiedAt) ?? null;
  const contactError = verifiedContactError(officialContact, contactVerifiedAt);
  if (contactError) throw new PromotionError(contactError, 400);

  const provenance =
    input.provenance === undefined ? (current.provenance as PromotionProvenance) : parseProvenance(input.provenance);
  const sourceLinks =
    input.sourceLinks === undefined ? current.sourceLinks : sanitizeText(String(input.sourceLinks || ""), 2000) || null;
  const factError = publicFactError(provenance, sourceLinks);
  if (factError) throw new PromotionError(factError, 400);

  const introductionReason =
    input.introductionReason === undefined
      ? current.introductionReason
      : sanitizeText(String(input.introductionReason || ""), 2000) || null;
  const fitRationale =
    input.fitRationale === undefined ? current.fitRationale : sanitizeText(String(input.fitRationale || ""), 2000) || null;
  const holdReason =
    input.holdReason === undefined ? current.holdReason : sanitizeText(String(input.holdReason || ""), 1000) || null;
  const excludeReason =
    input.excludeReason === undefined
      ? current.excludeReason
      : sanitizeText(String(input.excludeReason || ""), 1000) || null;

  const source = await resolveGallerySource(current.sourceType as "directory" | "gallery_profile" | "space", current.sourceId);
  const contactBlocked =
    Boolean(source?.contactBlocked) || (await refreshContactBlocked(officialContact || source?.officialContact || null, current.sourceId));
  const requestedReady = input.contactReady === undefined ? current.contactReady : Boolean(input.contactReady);
  if (contactBlocked && (requestedReady || statusRaw === "selected")) {
    throw new PromotionError("gallery_contact_blocked", 403);
  }
  const contactReady = requestedReady && !contactBlocked;
  const statusError = galleryTargetStatusError({
    status: statusRaw,
    introductionReason,
    fitRationale,
    holdReason,
    excludeReason,
    contactReady,
    contactBlocked,
  });
  if (statusError) throw new PromotionError(statusError, 400);

  if (input.interestArtworkIds !== undefined) {
    await syncInterestWorks(enrollmentId, targetId, input.interestArtworkIds);
  }

  return prisma.promotionGalleryTarget.update({
    where: { id: targetId },
    data: {
      artworkId,
      website: input.website === undefined ? current.website : sanitizeUrl(String(input.website || "")) || null,
      officialContact,
      exhibitionFocus:
        input.exhibitionFocus === undefined
          ? current.exhibitionFocus
          : sanitizeText(String(input.exhibitionFocus || ""), 2000) || null,
      representedArtists:
        input.representedArtists === undefined
          ? current.representedArtists
          : sanitizeText(String(input.representedArtists || ""), 2000) || null,
      introductionReason,
      fitRationale,
      sourceLinks,
      researchedAt:
        input.researchedAt === undefined ? current.researchedAt : parseOptionalDate(input.researchedAt) ?? current.researchedAt,
      contactVerifiedAt,
      status: statusRaw,
      holdReason,
      excludeReason,
      contactReady,
      contactBlocked,
      provenance,
    },
    include: targetInclude,
  });
}
