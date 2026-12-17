import { absoluteUrl, SITE_NAME, SITE_URL } from "@/lib/seo";

export const SHARE_IMAGE_WIDTH = 1200;
export const SHARE_IMAGE_HEIGHT = 630;

const BLOCKED_IMAGE_HOSTS = [
  "cdninstagram.com",
  "instagram.com",
  "fbcdn.net",
  "threads.net",
];

export function clampShareText(text: string | null | undefined, max = 160): string | undefined {
  if (!text) return undefined;
  const clean = String(text).replace(/\s+/g, " ").trim();
  if (!clean) return undefined;
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/** Absolute https image addresses that crawlers can fetch without Instagram CDN hotlinks. */
export function shareableImageUrl(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith("data:")) return undefined;
  if (trimmed.startsWith("/")) return absoluteUrl(trimmed);
  if (!/^https:\/\//i.test(trimmed)) return undefined;
  const host = hostOf(trimmed);
  if (!host) return undefined;
  if (BLOCKED_IMAGE_HOSTS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`))) {
    return undefined;
  }
  return trimmed;
}

export function shareCardImageUrl(input: {
  title: string;
  subtitle?: string | null;
  eyebrow?: string | null;
}): string {
  const params = new URLSearchParams();
  params.set("title", input.title.slice(0, 120));
  if (input.subtitle) params.set("subtitle", String(input.subtitle).slice(0, 160));
  if (input.eyebrow) params.set("eyebrow", String(input.eyebrow).slice(0, 80));
  return absoluteUrl(`/api/og/card?${params.toString()}`);
}

export function shareImageDescriptor(input: {
  url: string;
  alt: string;
  width?: number;
  height?: number;
}): {
  url: string;
  width: number;
  height: number;
  alt: string;
} {
  return {
    url: input.url,
    width: input.width ?? SHARE_IMAGE_WIDTH,
    height: input.height ?? SHARE_IMAGE_HEIGHT,
    alt: input.alt,
  };
}

export function pickShareImage(input: {
  candidates?: Array<string | null | undefined>;
  fallbackCard: { title: string; subtitle?: string | null; eyebrow?: string | null };
  alt: string;
}): { url: string; alt: string; generated: boolean } {
  for (const candidate of input.candidates || []) {
    const url = shareableImageUrl(candidate);
    if (url) return { url, alt: input.alt, generated: false };
  }
  return {
    url: shareCardImageUrl(input.fallbackCard),
    alt: input.alt,
    generated: true,
  };
}

export function communityPostShareImagePath(postId: string): string {
  return absoluteUrl(`/api/og/community-post/${encodeURIComponent(postId)}`);
}

export function publicArtworkShareImagePath(artworkId: string): string {
  return absoluteUrl(`/api/public-artwork/${encodeURIComponent(artworkId)}/image`);
}

export function openCallPosterShareImagePath(openCallId: string): string {
  return absoluteUrl(`/api/open-calls/${encodeURIComponent(openCallId)}/poster-image`);
}

export function galleryProfileShareImagePath(userId: string): string {
  return absoluteUrl(`/api/public-gallery/${encodeURIComponent(userId)}/image`);
}

export { SITE_NAME, SITE_URL, absoluteUrl };
