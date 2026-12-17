import type { Metadata } from "next";
import { ELIGIBILITY_UNKNOWN, FEE_UNKNOWN, listingFacts } from "@/lib/openCall/listingFacts";
import { loadPublicOpenCall } from "@/lib/openCall/publicListing";
import { openCallDetailSeo } from "@/lib/openCall/seoCopy";
import { isOpenCallDeadlineActive } from "@/lib/openCallValidation";
import { historyLocale, pinnedLocale } from "@/lib/history/requestLocale";
import { pageMetadata } from "@/lib/seo";

function hostOf(url?: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: { id: string };
}): Promise<Metadata> {
  const fallback = pageMetadata({
    title: "Open Call | ROB",
    description: "An open call listed on ROB.",
    path: `/open-calls/${params.id}`,
    localeUrl: pinnedLocale(),
    index: false,
  });
  try {
    const oc = await loadPublicOpenCall(params.id);
    if (!oc) return fallback;
    const facts = listingFacts({
      city: oc.city,
      theme: oc.theme,
      galleryDescription: oc.galleryDescription,
      externalUrl: oc.externalUrl,
      galleryWebsite: oc.galleryWebsite,
    });
    const seo = openCallDetailSeo({
      locale: historyLocale(),
      gallery: oc.gallery,
      theme: oc.theme,
      city: oc.city,
      country: oc.country,
      deadline: oc.deadline,
      active: isOpenCallDeadlineActive(oc.deadline),
      fee: facts.fee && facts.fee !== FEE_UNKNOWN ? facts.fee : null,
      eligibility: facts.eligibility && facts.eligibility !== ELIGIBILITY_UNKNOWN ? facts.eligibility : null,
      officialHost: hostOf(facts.officialApplicationUrl),
    });
    const image = oc.posterImage
      ? `/api/open-calls/${encodeURIComponent(params.id)}/poster-image`
      : undefined;
    return pageMetadata({
      title: seo.title,
      description: seo.description,
      path: `/open-calls/${params.id}`,
      localeUrl: pinnedLocale(),
      image,
      imageAlt: oc.theme || oc.gallery || seo.title,
      type: "article",
    });
  } catch {
    return fallback;
  }
}

export default function OpenCallDetailLayout({ children }: { children: React.ReactNode }) {
  return children;
}
