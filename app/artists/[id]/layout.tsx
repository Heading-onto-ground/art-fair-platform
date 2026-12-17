import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { pageMetadata } from "@/lib/seo";
import { loadPublicArtist } from "@/lib/history/queries";
import { artistPageDescription, artistPageTitle } from "@/lib/history/seo";
import { historyLocale, pinnedLocale } from "@/lib/history/requestLocale";
import { pickShareImage, SHARE_IMAGE_HEIGHT, SHARE_IMAGE_WIDTH } from "@/lib/sharePreview";

export const preferredRegion = "bom1";
export const runtime = "nodejs";

export async function generateMetadata({
  params,
}: {
  params: { id: string };
}): Promise<Metadata> {
  const locale = historyLocale();
  const localeUrl = pinnedLocale();
  const eyebrow = locale === "ko" ? "작가" : "Artist";
  const fallbackTitle = locale === "ko" ? "작가 | ROB" : "Artist | ROB";
  const fallbackDescription =
    locale === "ko"
      ? "ROB에 기록된 작가의 전시 이력입니다."
      : "A documented artist history on ROB.";
  const fallbackImage = pickShareImage({
    candidates: [],
    fallbackCard: {
      title: locale === "ko" ? "작가" : "Artist",
      subtitle: fallbackDescription,
      eyebrow,
    },
    alt: fallbackTitle,
  });
  const fallback = pageMetadata({
    title: fallbackTitle,
    description: fallbackDescription,
    path: `/artists/${params.id}`,
    index: false,
    localeUrl,
    image: fallbackImage.url,
    imageAlt: fallbackImage.alt,
    imageWidth: SHARE_IMAGE_WIDTH,
    imageHeight: SHARE_IMAGE_HEIGHT,
  });

  try {
    const loaded = await loadPublicArtist(params.id);
    if (loaded.kind === "history" || loaded.kind === "redirect") {
      const title = artistPageTitle(loaded.artist, locale);
      const description = artistPageDescription(loaded.artist, locale);
      return pageMetadata({
        title,
        description,
        path: `/artists/${loaded.artist.slug}`,
        index: loaded.artist.indexEligible,
        type: "profile",
        localeUrl,
        image: `/api/og/card?title=${encodeURIComponent(loaded.artist.canonicalName || title)}&subtitle=${encodeURIComponent(description)}&eyebrow=${encodeURIComponent(eyebrow)}`,
        imageAlt: loaded.artist.canonicalName || title,
        imageWidth: SHARE_IMAGE_WIDTH,
        imageHeight: SHARE_IMAGE_HEIGHT,
      });
    }
  } catch {
    // History tables may not be applied yet. Fall through to the account profile.
  }

  try {
    const a = await prisma.artistProfile.findFirst({
      where: { OR: [{ userId: params.id }, { artistId: params.id }] },
      select: {
        name: true,
        genre: true,
        city: true,
        country: true,
        bio: true,
        profileImage: true,
      },
    });
    if (!a) return fallback;

    const place = [a.city, a.country].filter(Boolean).join(", ");
    const descr = [a.genre, place].filter(Boolean).join(" · ");
    const title = descr ? `${a.name} — ${descr} | ROB` : `${a.name} | ROB`;
    const description = a.bio || `${a.name}${descr ? ` (${descr})` : ""}.`;
    const image = pickShareImage({
      candidates: [a.profileImage],
      fallbackCard: { title: a.name || eyebrow, subtitle: description, eyebrow },
      alt: a.name || title,
    });
    return pageMetadata({
      title,
      description,
      path: `/artists/${params.id}`,
      image: image.url,
      imageAlt: image.alt,
      imageWidth: SHARE_IMAGE_WIDTH,
      imageHeight: SHARE_IMAGE_HEIGHT,
      type: "profile",
      index: false,
      localeUrl,
    });
  } catch {
    return fallback;
  }
}

export default function ArtistDetailLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
