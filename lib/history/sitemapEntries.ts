import type { MetadataRoute } from "next";
import { withLocalePrefix } from "@/lib/history/localeUrl";
import { indexLocalesForPath } from "@/lib/i18n/coverage";
import { SITE_URL } from "@/lib/seo";

type Entry = MetadataRoute.Sitemap[number];

function entry(path: string, lastModified?: Date | null): Entry {
  const item: Entry = { url: `${SITE_URL}${path}` };
  if (lastModified) item.lastModified = new Date(lastModified);
  return item;
}

function localized(path: string, lastModified?: Date | null): Entry[] {
  return [
    entry(path, lastModified),
    ...indexLocalesForPath(path).map((locale) => entry(withLocalePrefix(path, locale), lastModified)),
  ];
}

export function publicSitemapEntries(input: {
  artists: { slug: string; updatedAt?: Date | null }[];
  exhibitions: { slug: string; updatedAt?: Date | null }[];
  spaces: { slug: string }[];
  openCalls?: { id: string; updatedAt?: Date | null }[];
}): Entry[] {
  return [
    ...localized("/"),
    ...localized("/open-calls"),
    ...localized("/about/why-rob"),
    ...localized("/about/how-to-use"),
    ...localized("/history/explore"),
    ...(input.openCalls ?? []).flatMap((call) => localized(`/open-calls/${encodeURIComponent(call.id)}`, call.updatedAt)),
    ...input.artists.flatMap((artist) => localized(`/artists/${encodeURIComponent(artist.slug)}`, artist.updatedAt)),
    ...input.exhibitions.flatMap((exhibition) => localized(`/exhibitions/${encodeURIComponent(exhibition.slug)}`, exhibition.updatedAt)),
    ...input.spaces.flatMap((space) => localized(`/spaces/${encodeURIComponent(space.slug)}`)),
  ];
}
