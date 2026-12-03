import { prisma } from "@/lib/prisma";
import { getOpenCallScheduleMap, upsertOpenCallSchedule } from "@/lib/openCallSchedule";

export type OpenCall = {
  id: string;
  galleryId: string;
  gallery: string;
  city: string;
  country: string;
  theme: string;
  deadline: string;
  exhibitionDate?: string;
  posterImage?: string | null;
  createdAt: number;
  isExternal?: boolean;
  externalEmail?: string;
  externalUrl?: string;
  galleryWebsite?: string;
  galleryDescription?: string;
};

function toOpenCall(row: any): OpenCall {
  const rawGallery = String(row.gallery || "").trim();
  const gallery = /korean\s*art\s*blog/i.test(rawGallery) ? "Open Call" : rawGallery;
  return {
    id: row.id,
    galleryId: row.galleryId,
    gallery,
    city: row.city,
    country: row.country,
    theme: row.theme,
    deadline: row.deadline,
    exhibitionDate: row.exhibitionDate ?? undefined,
    posterImage: row.posterImage ?? null,
    createdAt: row.createdAt instanceof Date ? row.createdAt.getTime() : Number(row.createdAt),
    isExternal: row.isExternal ?? false,
    externalEmail: row.externalEmail ?? undefined,
    externalUrl: row.externalUrl ?? undefined,
    galleryWebsite: row.galleryWebsite ?? undefined,
    galleryDescription: row.galleryDescription ?? undefined,
  };
}

async function withSchedule(openCalls: OpenCall[]): Promise<OpenCall[]> {
  if (openCalls.length === 0) return openCalls;
  const map = await getOpenCallScheduleMap(openCalls.map((oc) => oc.id));
  return openCalls.map((oc) => {
    const schedule = map.get(oc.id);
    if (!schedule?.exhibitionDate) return oc;
    return {
      ...oc,
      exhibitionDate: schedule.exhibitionDate,
    };
  });
}

export async function listOpenCalls(): Promise<OpenCall[]> {
  const rows = await prisma.openCall.findMany({ orderBy: { createdAt: "desc" } });
  return withSchedule(rows.map(toOpenCall));
}

export async function listOpenCallsByGallery(galleryId: string): Promise<OpenCall[]> {
  const rows = await prisma.openCall.findMany({ where: { galleryId }, orderBy: { createdAt: "desc" } });
  return withSchedule(rows.map(toOpenCall));
}

export async function getOpenCallById(id: string): Promise<OpenCall | null> {
  const row = await prisma.openCall.findUnique({ where: { id } });
  if (!row) return null;
  const [openCall] = await withSchedule([toOpenCall(row)]);
  return openCall ?? null;
}

export async function createOpenCall(input: {
  galleryId: string;
  gallery: string;
  city: string;
  country: string;
  theme: string;
  deadline: string;
  exhibitionDate?: string;
  posterImage?: string;
  isExternal?: boolean;
  externalEmail?: string;
  externalUrl?: string;
  galleryWebsite?: string;
  galleryDescription?: string;
}): Promise<OpenCall> {
  const row = await prisma.openCall.create({
    data: {
      galleryId: input.galleryId,
      gallery: input.gallery,
      city: input.city,
      country: input.country,
      theme: input.theme,
      deadline: input.deadline,
      posterImage: input.posterImage,
      isExternal: input.isExternal ?? false,
      externalEmail: input.externalEmail,
      externalUrl: input.externalUrl,
      galleryWebsite: input.galleryWebsite,
      galleryDescription: input.galleryDescription,
    },
  });
  const created = toOpenCall(row);
  const exhibitionDate = String(input.exhibitionDate || "").trim();
  if (exhibitionDate) {
    try {
      await upsertOpenCallSchedule({
        openCallId: created.id,
        exhibitionDate,
        applicationDeadline: created.deadline,
      });
      created.exhibitionDate = exhibitionDate;
    } catch (e) {
      console.error("OpenCallSchedule upsert error (non-fatal):", e);
    }
  }
  return created;
}

export async function updateOpenCallPoster(id: string, posterImage: string | null): Promise<OpenCall | null> {
  try {
    const row = await prisma.openCall.update({
      where: { id },
      data: { posterImage },
    });
    return toOpenCall(row);
  } catch {
    return null;
  }
}
