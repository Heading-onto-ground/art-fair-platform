import * as React from "react";
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { isOpenCallDeadlineActive, shouldHideOpenCallByValidation } from "@/lib/openCallValidation";

/** One catalog read is reused for 120 seconds. Next stores this in the shared data cache, not per visitor. */
export const OPEN_CALL_INDEX_LIMIT = 1000;
const CATALOG_REVALIDATE_SECONDS = 120;

/** Fictional rows inserted by the old empty-table seed. They are not search documents. */
const UNPUBLISHED_SEED_IDS = new Set([
  "ext_001", "ext_002", "ext_003", "ext_004", "ext_005",
  "ext_006", "ext_007", "ext_008", "ext_009", "ext_010",
  "oc_001", "oc_002", "oc_003", "oc_004", "oc_005",
]);

export type IndexableOpenCall = {
  id: string;
  galleryId: string;
  gallery: string;
  city: string;
  country: string;
  theme: string;
  deadline: string;
  exhibitionDate?: string;
  posterImage?: string | null;
  isExternal?: boolean;
  externalUrl?: string;
  galleryWebsite?: string;
  galleryDescription?: string;
  updatedAt: string;
};

type Row = {
  id: string;
  galleryId: string;
  gallery: string;
  city: string;
  country: string;
  theme: string;
  deadline: string;
  exhibitionDate: string | null;
  posterImage: string | null;
  isExternal: boolean;
  externalUrl: string | null;
  galleryWebsite: string | null;
  galleryDescription: string | null;
  createdAt: Date;
  updatedAt: Date;
};

const publicSelect = {
  id: true,
  galleryId: true,
  gallery: true,
  city: true,
  country: true,
  theme: true,
  deadline: true,
  exhibitionDate: true,
  posterImage: true,
  isExternal: true,
  externalUrl: true,
  galleryWebsite: true,
  galleryDescription: true,
  createdAt: true,
  updatedAt: true,
} as const;

function normalizeCountry(input: string): string {
  const value = String(input || "").trim();
  const compact = value.replace(/\s+/g, "").toLowerCase();
  if (compact === "대한민국" || compact === "한국" || compact === "southkorea" || compact === "republicofkorea") return "한국";
  return value;
}

function normalizeCity(input: string): string {
  const value = String(input || "").trim();
  const lower = value.toLowerCase();
  if (lower === "seould" || lower === "seoul d") return "Seoul";
  return value;
}

function hasSearchValue(row: { theme: string; gallery: string; deadline: string }): boolean {
  return Boolean(row.theme.trim() && row.gallery.trim() && /^\d{4}-\d{2}-\d{2}$/.test(row.deadline.trim()));
}

function toIndexable(row: Row): IndexableOpenCall {
  return {
    id: row.id,
    galleryId: row.galleryId,
    gallery: row.gallery,
    city: normalizeCity(row.city),
    country: normalizeCountry(row.country),
    theme: row.theme,
    deadline: row.deadline,
    exhibitionDate: row.exhibitionDate ?? undefined,
    posterImage: row.posterImage,
    isExternal: row.isExternal,
    externalUrl: row.externalUrl ?? undefined,
    galleryWebsite: row.galleryWebsite ?? undefined,
    galleryDescription: row.galleryDescription ?? undefined,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Active calls for the public list. Closed, undated, and invalid external calls stay out. */
export function selectIndexableOpenCalls(rows: Row[], invalidExternalIds: ReadonlySet<string>, limit = OPEN_CALL_INDEX_LIMIT): IndexableOpenCall[] {
  return selectSearchDocuments(rows, invalidExternalIds, limit).filter((call) => isOpenCallDeadlineActive(call.deadline));
}

/** Active and closed records that name a real call. Invalid external calls are omitted. */
export function selectSearchDocuments(rows: Row[], invalidExternalIds: ReadonlySet<string>, limit = OPEN_CALL_INDEX_LIMIT): IndexableOpenCall[] {
  return rows
    .filter((row) => hasSearchValue(row))
    .filter((row) => !UNPUBLISHED_SEED_IDS.has(row.id))
    .filter((row) => !row.isExternal || !invalidExternalIds.has(row.id))
    .slice(0, limit)
    .map(toIndexable);
}

async function invalidExternalIds(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  try {
    const rows = (await prisma.$queryRawUnsafe(
      `SELECT "openCallId", status FROM "OpenCallValidation" WHERE "openCallId" = ANY($1::text[])`,
      ids,
    )) as Array<{ openCallId: string; status: string | null }>;
    return new Set(
      rows
        .filter((row) => shouldHideOpenCallByValidation({ status: row.status ?? undefined }))
        .map((row) => row.openCallId),
    );
  } catch {
    return new Set();
  }
}

async function readPublicCatalog(): Promise<{ active: IndexableOpenCall[]; documents: IndexableOpenCall[] }> {
  const rows = await prisma.openCall.findMany({
    orderBy: [{ deadline: "desc" }, { updatedAt: "desc" }],
    take: OPEN_CALL_INDEX_LIMIT,
    select: publicSelect,
  });
  const invalid = await invalidExternalIds(rows.filter((row: Row) => row.isExternal).map((row: Row) => row.id));
  const documents = selectSearchDocuments(rows, invalid);
  return {
    active: documents.filter((call) => isOpenCallDeadlineActive(call.deadline)),
    documents,
  };
}

export const loadPublicOpenCallCatalog = unstable_cache(readPublicCatalog, ["public-open-calls-v3"], {
  revalidate: CATALOG_REVALIDATE_SECONDS,
});

export async function loadIndexableOpenCalls(): Promise<IndexableOpenCall[]> {
  return (await loadPublicOpenCallCatalog()).active;
}

export async function loadSitemapOpenCalls(): Promise<IndexableOpenCall[]> {
  return (await loadPublicOpenCallCatalog()).documents;
}

async function readPublicOpenCall(id: string): Promise<IndexableOpenCall | null> {
  const row = await prisma.openCall.findUnique({ where: { id }, select: publicSelect });
  if (!row || !hasSearchValue(row)) return null;
  if (row.isExternal && (await invalidExternalIds([row.id])).has(row.id)) return null;
  return toIndexable(row);
}

const loadCachedOpenCall = unstable_cache(readPublicOpenCall, ["public-open-call-v1"], {
  revalidate: CATALOG_REVALIDATE_SECONDS,
});

const requestCache = typeof (React as { cache?: <T extends (...args: never[]) => unknown>(fn: T) => T }).cache === "function"
  ? (React as { cache: <T extends (...args: never[]) => unknown>(fn: T) => T }).cache
  : <T extends (...args: never[]) => unknown>(fn: T) => fn;

export const loadPublicOpenCall = requestCache((id: string) => loadCachedOpenCall(id));
