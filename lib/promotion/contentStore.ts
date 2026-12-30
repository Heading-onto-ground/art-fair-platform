import { prisma as untypedPrisma } from "@/lib/prisma";
import type { PrismaClient } from "@prisma/client";
import { sanitizeText, sanitizeUrl } from "@/lib/sanitize";
import {
  contentPublishError,
  isContentStatus,
  isContentType,
  isPromotionProvenance,
  parseOptionalDate,
  publicFactError,
  type ContentStatus,
  type ContentType,
  type PromotionProvenance,
} from "@/lib/promotion/policy";
import { PromotionError } from "@/lib/promotion/store";
import { assertArtworkStillUsable, requireUsablePromotionArtwork } from "@/lib/promotion/artworkUse";

const prisma = untypedPrisma as PrismaClient;

const contentInclude = {
  artwork: {
    select: { id: true, title: true, caption: true, isPublic: true, inPortfolio: true },
  },
} as const;

function optionalInt(value: unknown): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return Math.round(n);
}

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

export async function listContentItems(enrollmentId: string) {
  await requireEnrollment(enrollmentId);
  return prisma.promotionContentItem.findMany({
    where: { enrollmentId },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    include: contentInclude,
  });
}

export async function createContentItem(
  enrollmentId: string,
  input: Record<string, unknown>,
) {
  await requireEnrollment(enrollmentId);

  const contentTypeRaw = String(input.contentType || "").trim();
  if (!isContentType(contentTypeRaw)) throw new PromotionError("invalid_content_type", 400);
  const contentType: ContentType = contentTypeRaw;

  const statusRaw = String(input.status || "planned").trim();
  if (!isContentStatus(statusRaw)) throw new PromotionError("invalid_status", 400);
  const status: ContentStatus = statusRaw;

  const title = sanitizeText(String(input.title || ""), 200);
  if (!title) throw new PromotionError("title_required", 400);

  const artworkId = sanitizeText(String(input.artworkId || ""), 64) || null;
  await requireUsablePromotionArtwork(enrollmentId, artworkId);

  const publishUrl = sanitizeUrl(String(input.publishUrl || "")) || null;
  const publishedAt = parseOptionalDate(input.publishedAt) ?? null;
  if (input.publishedAt && publishedAt === null) throw new PromotionError("invalid_published_at", 400);
  const publishError = contentPublishError(status, publishUrl, publishedAt);
  if (publishError) throw new PromotionError(publishError, 400);
  if (status === "published") await assertArtworkStillUsable(artworkId);

  const provenance = parseProvenance(input.provenance);
  const metricsSource = sanitizeText(String(input.metricsSource || ""), 200) || null;
  const factError = publicFactError(provenance, metricsSource);
  if (factError) throw new PromotionError(factError, 400);

  const productionMinutes = optionalInt(input.productionMinutes);
  const productionCost = optionalInt(input.productionCost);
  if (input.productionMinutes !== undefined && productionMinutes === undefined) {
    throw new PromotionError("invalid_production_minutes", 400);
  }
  if (input.productionCost !== undefined && productionCost === undefined) {
    throw new PromotionError("invalid_production_cost", 400);
  }

  return prisma.promotionContentItem.create({
    data: {
      enrollmentId,
      artworkId,
      contentType,
      platform: sanitizeText(String(input.platform || ""), 80) || null,
      title,
      planNotes: sanitizeText(String(input.planNotes || ""), 4000) || null,
      status,
      publishUrl,
      publishedAt,
      viewCount: optionalInt(input.viewCount) ?? null,
      likeCount: optionalInt(input.likeCount) ?? null,
      commentCount: optionalInt(input.commentCount) ?? null,
      saveCount: optionalInt(input.saveCount) ?? null,
      shareCount: optionalInt(input.shareCount) ?? null,
      productionMinutes: productionMinutes ?? null,
      productionCost: productionCost ?? null,
      metricsMeasuredAt: parseOptionalDate(input.metricsMeasuredAt) ?? null,
      metricsSource,
      provenance,
    },
    include: contentInclude,
  });
}

export async function updateContentItem(
  enrollmentId: string,
  contentId: string,
  input: Record<string, unknown>,
) {
  const current = await prisma.promotionContentItem.findFirst({
    where: { id: contentId, enrollmentId },
  });
  if (!current) throw new PromotionError("not_found", 404);

  const contentTypeRaw = input.contentType === undefined ? current.contentType : String(input.contentType || "").trim();
  if (!isContentType(contentTypeRaw)) throw new PromotionError("invalid_content_type", 400);

  const statusRaw = input.status === undefined ? current.status : String(input.status || "").trim();
  if (!isContentStatus(statusRaw)) throw new PromotionError("invalid_status", 400);

  const title = input.title === undefined ? current.title : sanitizeText(String(input.title || ""), 200);
  if (!title) throw new PromotionError("title_required", 400);

  const artworkId =
    input.artworkId === undefined ? current.artworkId : sanitizeText(String(input.artworkId || ""), 64) || null;
  const artworkChanged = artworkId !== current.artworkId;
  if (artworkChanged) await requireUsablePromotionArtwork(enrollmentId, artworkId);

  const publishUrl =
    input.publishUrl === undefined ? current.publishUrl : sanitizeUrl(String(input.publishUrl || "")) || null;
  const publishedAt =
    input.publishedAt === undefined ? current.publishedAt : parseOptionalDate(input.publishedAt) ?? null;
  if (input.publishedAt !== undefined && input.publishedAt !== null && input.publishedAt !== "" && publishedAt === null) {
    throw new PromotionError("invalid_published_at", 400);
  }

  const publishError = contentPublishError(statusRaw, publishUrl, publishedAt);
  if (publishError) throw new PromotionError(publishError, 400);

  const becomingPublished = statusRaw === "published" && current.status !== "published";
  if (artworkChanged || becomingPublished) await assertArtworkStillUsable(artworkId);

  const provenance = input.provenance === undefined ? (current.provenance as PromotionProvenance) : parseProvenance(input.provenance);
  const metricsSource =
    input.metricsSource === undefined ? current.metricsSource : sanitizeText(String(input.metricsSource || ""), 200) || null;
  const factError = publicFactError(provenance, metricsSource);
  if (factError) throw new PromotionError(factError, 400);

  return prisma.promotionContentItem.update({
    where: { id: contentId },
    data: {
      artworkId,
      contentType: contentTypeRaw,
      platform: input.platform === undefined ? current.platform : sanitizeText(String(input.platform || ""), 80) || null,
      title,
      planNotes: input.planNotes === undefined ? current.planNotes : sanitizeText(String(input.planNotes || ""), 4000) || null,
      status: statusRaw,
      publishUrl,
      publishedAt,
      viewCount: input.viewCount === undefined ? current.viewCount : optionalInt(input.viewCount) ?? null,
      likeCount: input.likeCount === undefined ? current.likeCount : optionalInt(input.likeCount) ?? null,
      commentCount: input.commentCount === undefined ? current.commentCount : optionalInt(input.commentCount) ?? null,
      saveCount: input.saveCount === undefined ? current.saveCount : optionalInt(input.saveCount) ?? null,
      shareCount: input.shareCount === undefined ? current.shareCount : optionalInt(input.shareCount) ?? null,
      productionMinutes:
        input.productionMinutes === undefined ? current.productionMinutes : optionalInt(input.productionMinutes) ?? null,
      productionCost: input.productionCost === undefined ? current.productionCost : optionalInt(input.productionCost) ?? null,
      metricsMeasuredAt:
        input.metricsMeasuredAt === undefined
          ? current.metricsMeasuredAt
          : parseOptionalDate(input.metricsMeasuredAt) ?? null,
      metricsSource,
      provenance,
    },
    include: contentInclude,
  });
}

export async function summarizePromotionActivity(enrollmentId: string) {
  await requireEnrollment(enrollmentId);
  const [contents, galleries] = await Promise.all([
    prisma.promotionContentItem.findMany({
      where: { enrollmentId },
      select: {
        status: true,
        publishedAt: true,
        createdAt: true,
        productionMinutes: true,
        productionCost: true,
        artwork: { select: { isPublic: true } },
      },
    }),
    prisma.promotionGalleryTarget.findMany({
      where: { enrollmentId },
      select: { status: true, researchedAt: true, createdAt: true, contactReady: true, contactBlocked: true },
    }),
  ]);

  const months = new Map<
    string,
    {
      month: string;
      contentCount: number;
      publishedCount: number;
      productionMinutes: number;
      productionCost: number;
      galleryCount: number;
      selectedGalleryCount: number;
    }
  >();

  function bucket(date: Date) {
    const month = date.toISOString().slice(0, 7);
    if (!months.has(month)) {
      months.set(month, {
        month,
        contentCount: 0,
        publishedCount: 0,
        productionMinutes: 0,
        productionCost: 0,
        galleryCount: 0,
        selectedGalleryCount: 0,
      });
    }
    return months.get(month)!;
  }

  for (const item of contents) {
    const row = bucket(item.publishedAt || item.createdAt);
    row.contentCount += 1;
    if (item.status === "published") row.publishedCount += 1;
    row.productionMinutes += item.productionMinutes || 0;
    row.productionCost += item.productionCost || 0;
  }
  for (const item of galleries) {
    const row = bucket(item.researchedAt || item.createdAt);
    row.galleryCount += 1;
    if (item.status === "selected") row.selectedGalleryCount += 1;
  }

  return {
    totals: {
      contentCount: contents.length,
      publishedCount: contents.filter((item) => item.status === "published").length,
      productionMinutes: contents.reduce((sum, item) => sum + (item.productionMinutes || 0), 0),
      productionCost: contents.reduce((sum, item) => sum + (item.productionCost || 0), 0),
      galleryCount: galleries.length,
      selectedGalleryCount: galleries.filter((item) => item.status === "selected").length,
      blockedGalleryCount: galleries.filter((item) => item.contactBlocked).length,
      withdrawnArtworkContentCount: contents.filter((item) => item.artwork && !item.artwork.isPublic).length,
    },
    months: [...months.values()].sort((a, b) => b.month.localeCompare(a.month)),
  };
}
