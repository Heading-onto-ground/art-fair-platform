import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { crawlRobots, pageMetadata } from "@/lib/seo";
import {
  SHARE_IMAGE_HEIGHT,
  SHARE_IMAGE_WIDTH,
  clampShareText,
  shareCardImageUrl,
} from "@/lib/sharePreview";

export async function generateMetadata({
  params,
}: {
  params: { id: string };
}): Promise<Metadata> {
  const fallback = pageMetadata({
    title: "Exhibition | ROB",
    description: "A documented exhibition on ROB.",
    path: `/exhibitions/${params.id}`,
    index: false,
    image: shareCardImageUrl({
      title: "Exhibition",
      subtitle: "A documented exhibition on ROB.",
      eyebrow: "Exhibition",
    }),
    imageWidth: SHARE_IMAGE_WIDTH,
    imageHeight: SHARE_IMAGE_HEIGHT,
  });

  try {
    const ex = await prisma.exhibition.findFirst({
      where: { id: params.id, isPublic: true },
      select: {
        title: true,
        city: true,
        country: true,
        description: true,
        startDate: true,
        endDate: true,
        space: { select: { name: true } },
      },
    });
    // Non-public or missing exhibitions should not be indexed.
    if (!ex) return { ...fallback, robots: crawlRobots(false, true) };

    const place = [ex.space?.name, ex.city, ex.country].filter(Boolean).join(", ");
    const when = [ex.startDate, ex.endDate]
      .filter(Boolean)
      .map((value) => new Date(value as Date).toISOString().slice(0, 10))
      .join(" – ");
    const title = place ? `${ex.title} — ${place} | ROB` : `${ex.title} | ROB`;
    const description =
      clampShareText(ex.description, 160) ||
      clampShareText([ex.title, place, when].filter(Boolean).join(" · "), 160) ||
      `${ex.title}${place ? ` at ${place}` : ""}.`;
    return pageMetadata({
      title,
      description,
      path: `/exhibitions/${params.id}`,
      type: "article",
      index: false,
      image: shareCardImageUrl({
        title: ex.title,
        subtitle: [place, when].filter(Boolean).join(" · ") || description,
        eyebrow: "Exhibition",
      }),
      imageAlt: ex.title,
      imageWidth: SHARE_IMAGE_WIDTH,
      imageHeight: SHARE_IMAGE_HEIGHT,
    });
  } catch {
    return fallback;
  }
}

export default function ExhibitionDetailLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
