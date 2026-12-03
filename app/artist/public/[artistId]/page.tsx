import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import ArtistProfileV2 from "./components/ArtistProfileV2";
import { loadPublicArtist } from "@/lib/artist/loadPublicArtist";
import { historyLocale, pinnedLocale } from "@/lib/history/requestLocale";
import { languageAlternates, openGraphLocale, SITE_URL as BASE_URL } from "@/lib/seo";

async function getArtistName(artistId: string): Promise<string | null> {
  try {
    const rows = await prisma.$queryRawUnsafe(
      `SELECT name, "exhibitions_public" FROM "ArtistProfile" WHERE "artistId" = $1 LIMIT 1`,
      artistId
    ) as any[];
    const row = rows[0];
    return row?.exhibitions_public ? (row.name ?? null) : null;
  } catch {
    return null;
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
  const name = await getArtistName(params.artistId);
  const title = name ? `${name} | ${record} | ROB` : `${record} | ROB`;
  const description = {
    en: "Public artist profile on Role of Bridge (ROB).",
    ko: "ROB의 작가 공개 프로필입니다.",
    ja: "ROBの公開アーティストプロフィールです。",
    "zh-Hans": "ROB 上的公开艺术家资料。",
    "zh-Hant": "ROB 上的公開藝術家資料。",
  }[locale];
  const alternates = languageAlternates(`/artist/public/${params.artistId}`, pinnedLocale());

  return {
    title: { absolute: title },
    description,
    alternates,
    openGraph: {
      title,
      description,
      type: "profile",
      locale: openGraphLocale(locale),
      url: alternates.canonical,
      images: [{ url: `${BASE_URL}/og/rob-exhibition.png` }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [`${BASE_URL}/og/rob-exhibition.png`],
    },
  };
}

export default async function ArtistPublicPage({ params }: { params: { artistId: string } }) {
  const data = await loadPublicArtist(params.artistId);
  return <ArtistProfileV2 locale={historyLocale()} initialData={data} />;
}
