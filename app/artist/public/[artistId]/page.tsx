import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import ArtistProfileV2 from "./components/ArtistProfileV2";
import { loadPublicArtist } from "@/lib/artist/loadPublicArtist";
import { historyLocale, pinnedLocale } from "@/lib/history/requestLocale";
import { pageMetadata } from "@/lib/seo";
import {
  SHARE_IMAGE_HEIGHT,
  SHARE_IMAGE_WIDTH,
  clampShareText,
  publicArtworkShareImagePath,
  shareCardImageUrl,
} from "@/lib/sharePreview";

async function getPublicArtistShare(artistId: string): Promise<{
  name: string | null;
  bio: string | null;
  artworkId: string | null;
}> {
  try {
    const rows = (await prisma.$queryRawUnsafe(
      `SELECT id, name, bio, "exhibitions_public" FROM "ArtistProfile" WHERE "artistId" = $1 LIMIT 1`,
      artistId
    )) as Array<{ id: string; name: string | null; bio: string | null; exhibitions_public: boolean }>;
    const row = rows[0];
    if (!row?.exhibitions_public) return { name: null, bio: null, artworkId: null };
    const artworks = (await prisma.$queryRawUnsafe(
      `SELECT a.id
       FROM "Artwork" a
       WHERE a."artistId" = $1
         AND a."isPublic" = true
         AND a."inPortfolio" = true
         AND (
           COALESCE(a."imageUrl", '') <> ''
           OR EXISTS (
             SELECT 1 FROM "ArtworkImage" ai
             WHERE ai."artworkId" = a.id AND COALESCE(ai.url, '') <> ''
           )
         )
       ORDER BY a."portfolioOrder" ASC NULLS LAST, a."createdAt" DESC
       LIMIT 1`,
      row.id
    )) as Array<{ id: string }>;
    return { name: row.name ?? null, bio: row.bio ?? null, artworkId: artworks[0]?.id ?? null };
  } catch {
    return { name: null, bio: null, artworkId: null };
  }
}

export async function generateMetadata(
  { params }: { params: { artistId: string } }
): Promise<Metadata> {
  const locale = historyLocale();
  const record = {
    en: "Artist",
    ko: "작가",
    ja: "アーティスト",
    "zh-Hans": "艺术家",
    "zh-Hant": "藝術家",
  }[locale];
  const share = await getPublicArtistShare(params.artistId);
  const title = share.name ? `${share.name} | ${record} | ROB` : `${record} | ROB`;
  const description =
    clampShareText(share.bio, 160) ||
    {
      en: "Public artist profile on Role of Bridge (ROB).",
      ko: "ROB의 작가 공개 프로필입니다.",
      ja: "ROBの公開アーティストプロフィールです。",
      "zh-Hans": "ROB 上的公开艺术家资料。",
      "zh-Hant": "ROB 上的公開藝術家資料。",
    }[locale];
  const image = share.artworkId
    ? publicArtworkShareImagePath(share.artworkId)
    : shareCardImageUrl({
        title: share.name || record,
        subtitle: description,
        eyebrow: record,
      });

  return pageMetadata({
    title,
    description,
    path: `/artist/public/${params.artistId}`,
    image,
    imageAlt: share.name || title,
    imageWidth: SHARE_IMAGE_WIDTH,
    imageHeight: SHARE_IMAGE_HEIGHT,
    type: "profile",
    localeUrl: pinnedLocale(),
  });
}

export default async function ArtistPublicPage({ params }: { params: { artistId: string } }) {
  const data = await loadPublicArtist(params.artistId);
  return <ArtistProfileV2 locale={historyLocale()} initialData={data} />;
}
