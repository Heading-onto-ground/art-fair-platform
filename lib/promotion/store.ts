import { prisma as untypedPrisma } from "@/lib/prisma";
import type { PrismaClient } from "@prisma/client";
import { sanitizeText } from "@/lib/sanitize";
import {
  activationError,
  artworkSelectionError,
  enrollmentPeriodError,
  isEnrollmentStatus,
  parseOptionalDate,
  type EnrollmentStatus,
} from "@/lib/promotion/policy";

const prisma = untypedPrisma as PrismaClient;

export class PromotionError extends Error {
  status: number;
  constructor(code: string, status: number) {
    super(code);
    this.status = status;
  }
}

const artistSelect = {
  id: true,
  artistId: true,
  name: true,
  country: true,
  city: true,
  instagram: true,
  artistEntity: { select: { id: true, slug: true, canonicalName: true } },
} as const;

export async function searchArtistProfiles(query: string, limit = 20) {
  const q = sanitizeText(query, 80);
  if (!q) return [];
  return prisma.artistProfile.findMany({
    where: {
      OR: [
        { artistId: { contains: q, mode: "insensitive" } },
        { name: { contains: q, mode: "insensitive" } },
      ],
    },
    take: Math.max(1, Math.min(limit, 40)),
    orderBy: { name: "asc" },
    select: {
      ...artistSelect,
      promotionEnrollment: { select: { id: true, status: true } },
    },
  });
}

export async function listEnrollments() {
  return prisma.promotionEnrollment.findMany({
    orderBy: { updatedAt: "desc" },
    include: {
      artistProfile: { select: artistSelect },
      _count: { select: { selectedWorks: true } },
    },
  });
}

export async function getEnrollment(id: string) {
  return prisma.promotionEnrollment.findUnique({
    where: { id },
    include: {
      artistProfile: { select: artistSelect },
      selectedWorks: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        include: {
          artwork: {
            select: {
              id: true,
              title: true,
              caption: true,
              medium: true,
              isPublic: true,
              inPortfolio: true,
              seriesId: true,
              series: { select: { id: true, title: true } },
            },
          },
        },
      },
    },
  });
}

async function resolveArtistProfile(input: { artistProfileId?: string; artistId?: string }) {
  const artistProfileId = sanitizeText(String(input.artistProfileId || ""), 64);
  const artistId = sanitizeText(String(input.artistId || ""), 80);
  if (artistProfileId) {
    return prisma.artistProfile.findUnique({
      where: { id: artistProfileId },
      select: { id: true, artistEntity: { select: { id: true } } },
    });
  }
  if (artistId) {
    return prisma.artistProfile.findUnique({
      where: { artistId },
      select: { id: true, artistEntity: { select: { id: true } } },
    });
  }
  return null;
}

export async function createEnrollment(input: {
  artistProfileId?: string;
  artistId?: string;
  status?: string;
  startsAt?: unknown;
  endsAt?: unknown;
  consentAt?: unknown;
  notes?: unknown;
}) {
  const profile = await resolveArtistProfile(input);
  if (!profile) throw new PromotionError("artist_not_found", 404);

  const statusRaw = String(input.status || "draft").trim();
  if (!isEnrollmentStatus(statusRaw)) throw new PromotionError("invalid_status", 400);
  const status: EnrollmentStatus = statusRaw;

  const startsAt = parseOptionalDate(input.startsAt) ?? null;
  const endsAt = parseOptionalDate(input.endsAt) ?? null;
  const consentAt = parseOptionalDate(input.consentAt) ?? null;
  if (input.startsAt !== undefined && input.startsAt !== null && input.startsAt !== "" && startsAt === null) {
    throw new PromotionError("invalid_starts_at", 400);
  }
  if (input.endsAt !== undefined && input.endsAt !== null && input.endsAt !== "" && endsAt === null) {
    throw new PromotionError("invalid_ends_at", 400);
  }
  if (input.consentAt !== undefined && input.consentAt !== null && input.consentAt !== "" && consentAt === null) {
    throw new PromotionError("invalid_consent_at", 400);
  }

  const periodError = enrollmentPeriodError(startsAt, endsAt);
  if (periodError) throw new PromotionError(periodError, 400);
  const activeError = activationError(status, consentAt);
  if (activeError) throw new PromotionError(activeError, 400);

  const existing = await prisma.promotionEnrollment.findUnique({
    where: { artistProfileId: profile.id },
    select: { id: true },
  });
  if (existing) throw new PromotionError("already_enrolled", 409);

  try {
    return await prisma.promotionEnrollment.create({
      data: {
        artistProfileId: profile.id,
        artistEntityId: profile.artistEntity?.id ?? null,
        status,
        startsAt,
        endsAt,
        consentAt,
        notes: sanitizeText(String(input.notes || ""), 2000) || null,
        provenance: "OPERATOR_RECORDED",
      },
      include: {
        artistProfile: { select: artistSelect },
        _count: { select: { selectedWorks: true } },
      },
    });
  } catch (error) {
    const code = typeof error === "object" && error && "code" in error ? String((error as { code?: string }).code) : "";
    if (code === "P2002") throw new PromotionError("already_enrolled", 409);
    throw error;
  }
}

export async function updateEnrollment(
  id: string,
  input: {
    status?: unknown;
    startsAt?: unknown;
    endsAt?: unknown;
    consentAt?: unknown;
    notes?: unknown;
  },
) {
  const current = await prisma.promotionEnrollment.findUnique({ where: { id } });
  if (!current) throw new PromotionError("not_found", 404);

  const statusRaw = input.status === undefined ? current.status : String(input.status || "").trim();
  if (!isEnrollmentStatus(statusRaw)) throw new PromotionError("invalid_status", 400);

  const startsAt = input.startsAt === undefined ? current.startsAt : parseOptionalDate(input.startsAt);
  const endsAt = input.endsAt === undefined ? current.endsAt : parseOptionalDate(input.endsAt);
  const consentAt = input.consentAt === undefined ? current.consentAt : parseOptionalDate(input.consentAt);
  if (startsAt === undefined) throw new PromotionError("invalid_starts_at", 400);
  if (endsAt === undefined) throw new PromotionError("invalid_ends_at", 400);
  if (consentAt === undefined) throw new PromotionError("invalid_consent_at", 400);

  const periodError = enrollmentPeriodError(startsAt, endsAt);
  if (periodError) throw new PromotionError(periodError, 400);
  const activeError = activationError(statusRaw, consentAt);
  if (activeError) throw new PromotionError(activeError, 400);

  return prisma.promotionEnrollment.update({
    where: { id },
    data: {
      status: statusRaw,
      startsAt,
      endsAt,
      consentAt,
      notes: input.notes === undefined ? current.notes : sanitizeText(String(input.notes || ""), 2000) || null,
    },
    include: {
      artistProfile: { select: artistSelect },
      _count: { select: { selectedWorks: true } },
    },
  });
}

export async function listSelectableArtworks(enrollmentId: string) {
  const enrollment = await prisma.promotionEnrollment.findUnique({
    where: { id: enrollmentId },
    select: { id: true, artistProfileId: true },
  });
  if (!enrollment) throw new PromotionError("not_found", 404);

  const [artworks, selected] = await Promise.all([
    prisma.artwork.findMany({
      where: { artistId: enrollment.artistProfileId, isPublic: true },
      orderBy: [{ portfolioOrder: "asc" }, { createdAt: "desc" }],
      select: {
        id: true,
        title: true,
        caption: true,
        medium: true,
        isPublic: true,
        inPortfolio: true,
        seriesId: true,
        series: { select: { id: true, title: true } },
      },
    }),
    prisma.promotionSelectedWork.findMany({
      where: { enrollmentId },
      select: { artworkId: true },
    }),
  ]);

  const selectedIds = new Set(selected.map((row) => row.artworkId));
  return artworks.map((artwork) => ({ ...artwork, selected: selectedIds.has(artwork.id) }));
}

export async function selectArtwork(enrollmentId: string, artworkIdRaw: unknown, noteRaw?: unknown) {
  const artworkId = sanitizeText(String(artworkIdRaw || ""), 64);
  if (!artworkId) throw new PromotionError("artwork_id_required", 400);

  const enrollment = await prisma.promotionEnrollment.findUnique({
    where: { id: enrollmentId },
    select: { id: true, artistProfileId: true },
  });
  if (!enrollment) throw new PromotionError("not_found", 404);

  const artwork = await prisma.artwork.findUnique({
    where: { id: artworkId },
    select: { id: true, artistId: true, isPublic: true },
  });
  if (!artwork) throw new PromotionError("artwork_not_found", 404);

  const selectionError = artworkSelectionError({
    enrollmentArtistProfileId: enrollment.artistProfileId,
    artworkArtistProfileId: artwork.artistId,
    artworkIsPublic: artwork.isPublic,
  });
  if (selectionError) throw new PromotionError(selectionError, selectionError === "artwork_not_owned" ? 403 : 400);

  const existing = await prisma.promotionSelectedWork.findUnique({
    where: { enrollmentId_artworkId: { enrollmentId, artworkId } },
  });
  if (existing) return existing;

  const last = await prisma.promotionSelectedWork.findFirst({
    where: { enrollmentId },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });

  return prisma.promotionSelectedWork.create({
    data: {
      enrollmentId,
      artworkId,
      sortOrder: (last?.sortOrder ?? -1) + 1,
      note: sanitizeText(String(noteRaw || ""), 500) || null,
      provenance: "OPERATOR_RECORDED",
    },
  });
}

export async function unselectArtwork(enrollmentId: string, artworkIdRaw: unknown) {
  const artworkId = sanitizeText(String(artworkIdRaw || ""), 64);
  if (!artworkId) throw new PromotionError("artwork_id_required", 400);

  const enrollment = await prisma.promotionEnrollment.findUnique({
    where: { id: enrollmentId },
    select: { id: true },
  });
  if (!enrollment) throw new PromotionError("not_found", 404);

  await prisma.promotionSelectedWork.deleteMany({
    where: { enrollmentId, artworkId },
  });
  return { ok: true };
}
