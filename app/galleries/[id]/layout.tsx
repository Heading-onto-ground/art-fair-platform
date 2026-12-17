import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { pageMetadata } from "@/lib/seo";
import {
  SHARE_IMAGE_HEIGHT,
  SHARE_IMAGE_WIDTH,
  clampShareText,
  galleryProfileShareImagePath,
  shareCardImageUrl,
  shareableImageUrl,
} from "@/lib/sharePreview";

export async function generateMetadata({
  params,
}: {
  params: { id: string };
}): Promise<Metadata> {
  const fallback = pageMetadata({
    title: "Gallery | ROB",
    description:
      "Discover galleries and their open calls on ROB — Role of Bridge, a global art platform.",
    path: `/galleries/${params.id}`,
    image: shareCardImageUrl({
      title: "Gallery",
      subtitle: "Discover galleries and open calls on ROB.",
      eyebrow: "Gallery",
    }),
    imageWidth: SHARE_IMAGE_WIDTH,
    imageHeight: SHARE_IMAGE_HEIGHT,
  });

  try {
    const g = await prisma.galleryProfile.findFirst({
      where: { userId: params.id },
      select: { name: true, city: true, country: true, bio: true, profileImage: true, userId: true },
    });
    if (!g) return fallback;

    const place = [g.city, g.country].filter(Boolean).join(", ");
    const title = place ? `${g.name} — ${place} | ROB` : `${g.name} | ROB`;
    const description =
      clampShareText(g.bio, 160) ||
      `${g.name}${place ? ` in ${place}` : ""} — view this gallery's profile and open calls on ROB, a global art platform.`;
    const image =
      shareableImageUrl(g.profileImage) ||
      (g.profileImage
        ? galleryProfileShareImagePath(g.userId)
        : shareCardImageUrl({
            title: g.name,
            subtitle: place || description,
            eyebrow: "Gallery",
          }));
    return pageMetadata({
      title,
      description,
      path: `/galleries/${params.id}`,
      image,
      imageAlt: g.name,
      imageWidth: SHARE_IMAGE_WIDTH,
      imageHeight: SHARE_IMAGE_HEIGHT,
      type: "profile",
    });
  } catch {
    return fallback;
  }
}

export default function GalleryDetailLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
