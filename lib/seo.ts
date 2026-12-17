import type { Metadata } from "next";
import type { HistoryLocale } from "@/lib/history/locale";
import { splitLocalePath, withLocalePrefix } from "@/lib/history/localeUrl";
import { indexLocalesForPath } from "@/lib/i18n/coverage";

export const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://rob-roleofbridge.com"
).replace(/\/$/, "");

export const SITE_NAME = "ROB — Role of Bridge";
export const CANONICAL_HOST = "rob-roleofbridge.com";

export function absoluteUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${SITE_URL}${normalized}`;
}

export function languageAlternates(path: string, localeUrl: HistoryLocale | null) {
  const raw = path.startsWith("/") ? path : `/${path}`;
  const { path: bare } = splitLocalePath(raw);
  const indexed = indexLocalesForPath(bare);
  const canonicalLocale = localeUrl && indexed.includes(localeUrl) ? localeUrl : null;
  const canonicalPath = canonicalLocale ? withLocalePrefix(bare, canonicalLocale) : bare;
  const languages: Record<string, string> = {};
  for (const locale of indexed) {
    languages[locale] = absoluteUrl(withLocalePrefix(bare, locale));
  }
  languages["x-default"] = absoluteUrl(bare);
  return {
    canonical: absoluteUrl(canonicalPath),
    languages,
  };
}

export function openGraphLocale(locale: HistoryLocale | null): string {
  if (locale === "ko") return "ko_KR";
  if (locale === "ja") return "ja_JP";
  if (locale === "zh-Hans") return "zh_CN";
  if (locale === "zh-Hant") return "zh_TW";
  return "en_US";
}

function clamp(text: string | null | undefined, max = 160): string | undefined {
  if (!text) return undefined;
  const clean = String(text).replace(/\s+/g, " ").trim();
  if (!clean) return undefined;
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/**
 * Builds page-level Metadata (title, description, canonical, Open Graph, Twitter)
 * for a public entity page. Used from per-segment `layout.tsx` files so the
 * existing interactive client pages stay untouched while crawlers still get
 * server-rendered head tags.
 */
export function crawlRobots(index: boolean, follow = true): Metadata["robots"] {
  if (process.env.VERCEL_ENV === "preview") return { index: false, follow: false };
  return { index, follow };
}

export function pageMetadata(input: {
  title: string;
  description?: string | null;
  path: string;
  image?: string | null;
  imageAlt?: string | null;
  imageWidth?: number;
  imageHeight?: number;
  type?: "website" | "article" | "profile";
  index?: boolean;
  localeUrl?: HistoryLocale | null;
}): Metadata {
  const description = clamp(input.description);
  const alternates = languageAlternates(input.path, input.localeUrl ?? null);
  const url = alternates.canonical;
  const indexed = indexLocalesForPath(input.path);
  const indexedLocale = input.localeUrl && indexed.includes(input.localeUrl) ? input.localeUrl : null;
  // Data-URI images are not valid OG images. Relative site paths become absolute.
  const rawImage = String(input.image || "").trim();
  const image = rawImage.startsWith("/")
    ? absoluteUrl(rawImage)
    : /^https:\/\//i.test(rawImage)
      ? rawImage
      : undefined;
  const images = image
    ? [
        {
          url: image,
          width: input.imageWidth || 1200,
          height: input.imageHeight || 630,
          alt: clamp(input.imageAlt || input.title, 120) || input.title,
        },
      ]
    : undefined;

  return {
    // Titles passed here already end with "| ROB"; bypass the root layout's
    // "%s | ROB" template to avoid a doubled suffix.
    title: { absolute: input.title },
    description,
    alternates,
    robots: crawlRobots(input.index !== false, true),
    openGraph: {
      type: input.type || "website",
      url,
      title: input.title,
      description,
      siteName: SITE_NAME,
      locale: openGraphLocale(indexedLocale),
      ...(images ? { images } : {}),
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title: input.title,
      description,
      ...(image ? { images: [image] } : {}),
    },
  };
}
