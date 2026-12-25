import { prisma as untypedPrisma } from "@/lib/prisma";
import type { PrismaClient } from "@prisma/client";
import { sanitizeText } from "@/lib/sanitize";
import type { GallerySourceType } from "@/lib/promotion/policy";

const prisma = untypedPrisma as PrismaClient;

export type GalleryLookupHit = {
  sourceType: GallerySourceType;
  sourceId: string;
  galleryName: string;
  country: string | null;
  city: string | null;
  website: string | null;
  officialContact: string | null;
  exhibitionFocus: string | null;
  contactBlocked: boolean;
};

async function tableExists(tableName: string) {
  const rows = (await prisma.$queryRawUnsafe(
    `SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = $1 LIMIT 1`,
    tableName,
  )) as Array<{ "?column?": number }>;
  return rows.length > 0;
}

async function contactBlocked(email: string | null, galleryId: string | null) {
  const normalized = String(email || "").trim().toLowerCase();
  if (await tableExists("GalleryEmailDirectory")) {
    if (normalized) {
      const blockedEmail = (await prisma.$queryRawUnsafe(
        `SELECT 1 FROM "GalleryEmailDirectory" WHERE lower("email") = $1 AND "isBlocked" = true LIMIT 1`,
        normalized,
      )) as unknown[];
      if (blockedEmail.length > 0) return true;
    }
    if (galleryId) {
      const blockedGallery = (await prisma.$queryRawUnsafe(
        `SELECT 1 FROM "GalleryEmailDirectory" WHERE "galleryId" = $1 AND "isBlocked" = true LIMIT 1`,
        galleryId,
      )) as unknown[];
      if (blockedGallery.length > 0) return true;
    }
  }
  if (normalized) {
    const unsubscribed = await prisma.outreachRecord.findFirst({
      where: { toEmail: { equals: normalized, mode: "insensitive" }, status: "unsubscribed" },
      select: { id: true },
    });
    if (unsubscribed) return true;
  }
  return false;
}

export async function searchPromotionGalleries(input: { q?: string; country?: string; city?: string; limit?: number }) {
  const q = sanitizeText(String(input.q || ""), 80);
  const country = sanitizeText(String(input.country || ""), 80);
  const city = sanitizeText(String(input.city || ""), 80);
  const limit = Math.max(1, Math.min(input.limit ?? 20, 40));
  const hits: GalleryLookupHit[] = [];

  if (await tableExists("ExternalGalleryDirectory")) {
    const clauses: string[] = [];
    const values: unknown[] = [];
    if (q) {
      values.push(`%${q}%`);
      clauses.push(`("name" ILIKE $${values.length} OR "city" ILIKE $${values.length} OR "country" ILIKE $${values.length})`);
    }
    if (country) {
      values.push(`%${country}%`);
      clauses.push(`"country" ILIKE $${values.length}`);
    }
    if (city) {
      values.push(`%${city}%`);
      clauses.push(`"city" ILIKE $${values.length}`);
    }
    values.push(limit);
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const rows = (await prisma.$queryRawUnsafe(
      `SELECT "galleryId", "name", "country", "city", "website", "externalEmail", "bio"
       FROM "ExternalGalleryDirectory"
       ${where}
       ORDER BY "qualityScore" DESC, "name" ASC
       LIMIT $${values.length}`,
      ...values,
    )) as Array<{
      galleryId: string;
      name: string;
      country: string | null;
      city: string | null;
      website: string | null;
      externalEmail: string | null;
      bio: string | null;
    }>;
    for (const row of rows) {
      hits.push({
        sourceType: "directory",
        sourceId: row.galleryId,
        galleryName: row.name,
        country: row.country,
        city: row.city,
        website: row.website,
        officialContact: row.externalEmail,
        exhibitionFocus: row.bio,
        contactBlocked: await contactBlocked(row.externalEmail, row.galleryId),
      });
    }
  }

  const profiles = await prisma.galleryProfile.findMany({
    where: {
      AND: [
        q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { galleryId: { contains: q, mode: "insensitive" } },
                { city: { contains: q, mode: "insensitive" } },
                { country: { contains: q, mode: "insensitive" } },
              ],
            }
          : {},
        country ? { country: { contains: country, mode: "insensitive" } } : {},
        city ? { city: { contains: city, mode: "insensitive" } } : {},
      ],
    },
    take: limit,
    orderBy: { name: "asc" },
    select: {
      id: true,
      galleryId: true,
      name: true,
      country: true,
      city: true,
      website: true,
      bio: true,
      user: { select: { email: true } },
    },
  });
  for (const row of profiles) {
    hits.push({
      sourceType: "gallery_profile",
      sourceId: row.id,
      galleryName: row.name,
      country: row.country,
      city: row.city,
      website: row.website,
      officialContact: row.user.email,
      exhibitionFocus: row.bio,
      contactBlocked: await contactBlocked(row.user.email, row.galleryId),
    });
  }

  const spaces = await prisma.space.findMany({
    where: {
      AND: [
        q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { city: { contains: q, mode: "insensitive" } },
                { country: { contains: q, mode: "insensitive" } },
              ],
            }
          : {},
        country ? { country: { contains: country, mode: "insensitive" } } : {},
        city ? { city: { contains: city, mode: "insensitive" } } : {},
      ],
    },
    take: limit,
    orderBy: { name: "asc" },
    select: { id: true, name: true, country: true, city: true, website: true, type: true },
  });
  for (const row of spaces) {
    hits.push({
      sourceType: "space",
      sourceId: row.id,
      galleryName: row.name,
      country: row.country,
      city: row.city,
      website: row.website,
      officialContact: null,
      exhibitionFocus: row.type,
      contactBlocked: await contactBlocked(null, row.id),
    });
  }

  return hits.slice(0, limit);
}

export async function resolveGallerySource(sourceType: GallerySourceType, sourceId: string) {
  if (sourceType === "directory") {
    if (!(await tableExists("ExternalGalleryDirectory"))) return null;
    const rows = (await prisma.$queryRawUnsafe(
      `SELECT "galleryId", "name", "country", "city", "website", "externalEmail", "bio"
       FROM "ExternalGalleryDirectory" WHERE "galleryId" = $1 LIMIT 1`,
      sourceId,
    )) as Array<{
      galleryId: string;
      name: string;
      country: string | null;
      city: string | null;
      website: string | null;
      externalEmail: string | null;
      bio: string | null;
    }>;
    const row = rows[0];
    if (!row) return null;
    return {
      sourceType,
      sourceId: row.galleryId,
      galleryName: row.name,
      country: row.country,
      city: row.city,
      website: row.website,
      officialContact: row.externalEmail,
      exhibitionFocus: row.bio,
      contactBlocked: await contactBlocked(row.externalEmail, row.galleryId),
    } satisfies GalleryLookupHit;
  }

  if (sourceType === "gallery_profile") {
    const row = await prisma.galleryProfile.findUnique({
      where: { id: sourceId },
      select: {
        id: true,
        galleryId: true,
        name: true,
        country: true,
        city: true,
        website: true,
        bio: true,
        user: { select: { email: true } },
      },
    });
    if (!row) return null;
    return {
      sourceType,
      sourceId: row.id,
      galleryName: row.name,
      country: row.country,
      city: row.city,
      website: row.website,
      officialContact: row.user.email,
      exhibitionFocus: row.bio,
      contactBlocked: await contactBlocked(row.user.email, row.galleryId),
    } satisfies GalleryLookupHit;
  }

  const space = await prisma.space.findUnique({
    where: { id: sourceId },
    select: { id: true, name: true, country: true, city: true, website: true, type: true },
  });
  if (!space) return null;
  return {
    sourceType,
    sourceId: space.id,
    galleryName: space.name,
    country: space.country,
    city: space.city,
    website: space.website,
    officialContact: null,
    exhibitionFocus: space.type,
    contactBlocked: await contactBlocked(null, space.id),
  } satisfies GalleryLookupHit;
}

export async function refreshContactBlocked(email: string | null, sourceId: string | null) {
  return contactBlocked(email, sourceId);
}
