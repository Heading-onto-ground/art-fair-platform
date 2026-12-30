import { prisma as untypedPrisma } from "@/lib/prisma";
import type { PrismaClient } from "@prisma/client";
import { artworkPromotionUseError } from "@/lib/promotion/policy";
import { PromotionError } from "@/lib/promotion/store";

const prisma = untypedPrisma as PrismaClient;

export async function requireUsablePromotionArtwork(enrollmentId: string, artworkId: string | null | undefined) {
  if (!artworkId) return null;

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

  const selected = await prisma.promotionSelectedWork.findUnique({
    where: { enrollmentId_artworkId: { enrollmentId, artworkId } },
    select: { id: true },
  });

  const error = artworkPromotionUseError({
    enrollmentArtistProfileId: enrollment.artistProfileId,
    artworkArtistProfileId: artwork.artistId,
    artworkIsPublic: artwork.isPublic,
    artworkSelected: Boolean(selected),
  });
  if (error) throw new PromotionError(error, error === "artwork_not_owned" ? 403 : 400);
  return artwork;
}

export async function assertArtworkStillUsable(artworkId: string | null | undefined) {
  if (!artworkId) return;
  const artwork = await prisma.artwork.findUnique({
    where: { id: artworkId },
    select: { isPublic: true },
  });
  if (!artwork) throw new PromotionError("artwork_not_found", 404);
  if (!artwork.isPublic) throw new PromotionError("artwork_not_public", 400);
}
