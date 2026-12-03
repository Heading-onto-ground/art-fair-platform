import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

type ImportItem = {
  id?: string;
  galleryId?: string;
  gallery?: string;
  city?: string;
  country?: string;
  theme?: string;
  deadline?: string;
  exhibitionDate?: string | null;
  isExternal?: boolean;
  externalUrl?: string | null;
  galleryWebsite?: string | null;
  galleryDescription?: string | null;
};

export async function POST(req: Request) {
  if (process.env.VERCEL_ENV !== "preview") {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  const body = await req.json().catch(() => null);
  const items = Array.isArray(body?.items) ? (body.items as ImportItem[]).slice(0, 40) : [];
  let saved = 0;
  for (const item of items) {
    const id = String(item.id || "").trim();
    const gallery = String(item.gallery || "").trim();
    const theme = String(item.theme || "").trim();
    const deadline = String(item.deadline || "").trim();
    if (!id || !gallery || !theme || !deadline) continue;
    await prisma.openCall.upsert({
      where: { id },
      create: {
        id,
        galleryId: String(item.galleryId || "preview-import"),
        gallery,
        city: String(item.city || ""),
        country: String(item.country || ""),
        theme,
        deadline,
        exhibitionDate: item.exhibitionDate || null,
        isExternal: Boolean(item.isExternal),
        externalUrl: item.externalUrl || null,
        galleryWebsite: item.galleryWebsite || null,
        galleryDescription: item.galleryDescription || null,
      },
      update: {
        gallery,
        city: String(item.city || ""),
        country: String(item.country || ""),
        theme,
        deadline,
      },
    });
    saved += 1;
  }
  return NextResponse.json({ saved });
}
