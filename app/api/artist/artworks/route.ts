import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { syncArtworkHashtags, loadHashtagsForArtworks } from "@/lib/artworkHashtags";
import { serializeArtwork } from "@/lib/artworkSerialize";
import { parsePostType } from "@/lib/artworkTypes";

export const dynamic = "force-dynamic";

async function withHashtags<T extends { id: string }>(items: T[]) {
  const tagMap = await loadHashtagsForArtworks(items.map((i) => i.id));
  return items.map((item) => ({
    item,
    hashtags: tagMap.get(item.id) ?? [],
  }));
}

/** GET — list artworks for authenticated artist (newest first) */
export async function GET() {
  const session = getServerSession();
  if (!session || session.role !== "artist") {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const profile = await prisma.artistProfile.findUnique({
    where: { userId: session.userId },
    select: { id: true },
  });
  if (!profile) return NextResponse.json({ artworks: [] });

  const artworks = await prisma.artwork.findMany({
    where: { artistId: profile.id },
    orderBy: { createdAt: "desc" },
    include: {
      series: { select: { id: true, title: true } },
      images: { select: { url: true, position: true }, orderBy: { position: "asc" } },
    },
  });

  const tagged = await withHashtags(artworks);
  return NextResponse.json({
    artworks: tagged.map(({ item, hashtags }) => serializeArtwork(item as Parameters<typeof serializeArtwork>[0], hashtags)),
  });
}

/** POST — direct artwork upload is no longer part of ROB. */
export async function POST() {
  return NextResponse.json({ ok: false, error: "direct_upload_removed" }, { status: 410 });
}


/** PATCH — update artwork metadata */
export async function PATCH(req: NextRequest) {
  const session = getServerSession();
  if (!session || session.role !== "artist") {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const profile = await prisma.artistProfile.findUnique({
    where: { userId: session.userId },
    select: { id: true },
  });
  if (!profile) {
    return NextResponse.json({ ok: false, error: "profile not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));

  // Portfolio reorder: { orderedIds: string[] } — index becomes portfolioOrder
  if (Array.isArray(body.orderedIds)) {
    const orderedIds = body.orderedIds.filter(
      (v: unknown): v is string => typeof v === "string" && v.trim().length > 0,
    );
    if (orderedIds.length === 0) {
      return NextResponse.json({ ok: false, error: "orderedIds required" }, { status: 400 });
    }
    const owned = await prisma.artwork.findMany({
      where: { id: { in: orderedIds }, artistId: profile.id },
      select: { id: true },
    });
    const ownedIds = new Set(owned.map((a: { id: string }) => a.id));
    await prisma.$transaction(
      orderedIds
        .filter((id: string) => ownedIds.has(id))
        .map((id: string, index: number) =>
          prisma.artwork.update({ where: { id }, data: { portfolioOrder: index } }),
        ),
    );
    return NextResponse.json({ ok: true, count: ownedIds.size });
  }

  // Batch portfolio toggle: { ids: string[], inPortfolio: boolean }
  if (Array.isArray(body.ids)) {
    if (typeof body.inPortfolio !== "boolean") {
      return NextResponse.json({ ok: false, error: "inPortfolio required" }, { status: 400 });
    }
    const ids = body.ids.filter((v: unknown): v is string => typeof v === "string" && v.trim().length > 0);
    if (ids.length === 0) {
      return NextResponse.json({ ok: false, error: "ids required" }, { status: 400 });
    }
    const result = await prisma.artwork.updateMany({
      where: { id: { in: ids }, artistId: profile.id },
      data: { inPortfolio: body.inPortfolio },
    });
    return NextResponse.json({ ok: true, count: result.count });
  }

  const id = String(body.id || "").trim();
  if (!id) return NextResponse.json({ ok: false, error: "id required" }, { status: 400 });

  const existing = await prisma.artwork.findFirst({
    where: { id, artistId: profile.id },
  });
  if (!existing) {
    return NextResponse.json({ ok: false, error: "not found" }, { status: 404 });
  }

  const data: {
    title?: string | null;
    caption?: string | null;
    inPortfolio?: boolean;
    isPublic?: boolean;
    seriesId?: string | null;
    postType?: string;
  } = {};

  if (typeof body.title === "string") data.title = body.title.trim() || null;
  if (typeof body.caption === "string") data.caption = body.caption.trim() || null;
  if (typeof body.inPortfolio === "boolean") data.inPortfolio = body.inPortfolio;
  if (typeof body.isPublic === "boolean") data.isPublic = body.isPublic;
  if (body.postType) data.postType = parsePostType(body.postType);
  if (body.seriesId === null) data.seriesId = null;
  if (typeof body.seriesId === "string" && body.seriesId.trim()) {
    const series = await prisma.artworkSeries.findFirst({
      where: { id: body.seriesId.trim(), artistId: profile.id },
    });
    if (series) data.seriesId = series.id;
  }

  const artwork = await prisma.artwork.update({
    where: { id },
    data,
    include: {
      series: { select: { id: true, title: true } },
      images: { select: { url: true, position: true }, orderBy: { position: "asc" } },
    },
  });

  const hashtags =
    typeof body.caption === "string"
      ? await syncArtworkHashtags(artwork.id, artwork.caption)
      : (await loadHashtagsForArtworks([artwork.id])).get(artwork.id) ?? [];

  return NextResponse.json({ ok: true, artwork: serializeArtwork(artwork, hashtags) });
}

/** DELETE — remove artwork */
export async function DELETE(req: NextRequest) {
  const session = getServerSession();
  if (!session || session.role !== "artist") {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const profile = await prisma.artistProfile.findUnique({
    where: { userId: session.userId },
    select: { id: true },
  });
  if (!profile) {
    return NextResponse.json({ ok: false, error: "profile not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "").trim();
  if (!id) return NextResponse.json({ ok: false, error: "id required" }, { status: 400 });

  const existing = await prisma.artwork.findFirst({
    where: { id, artistId: profile.id },
  });
  if (!existing) {
    return NextResponse.json({ ok: false, error: "not found" }, { status: 404 });
  }

  const archived = await prisma.communityArtworkSubmission.count({ where: { artworkId: id } });
  if (archived > 0) {
    return NextResponse.json({
      ok: false,
      error: "community_archive",
      message: "This work is linked to a community topic. Withdraw the submission before deleting it.",
    }, { status: 409 });
  }

  await prisma.artwork.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
