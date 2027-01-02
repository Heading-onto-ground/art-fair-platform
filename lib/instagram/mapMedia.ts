import { parseHashtags } from "@/lib/hashtags";
import type { IgGraphMedia, IgMediaType } from "./types";

export type MappedMedia = {
  externalMediaId: string;
  permalink: string;
  publishedAt: Date;
  mediaType: IgMediaType;
  caption: string | null;
  hashtags: string[];
  mediaUrl: string | null;
  childUrls: string[];
};

export type MapResult =
  | { ok: true; media: MappedMedia }
  | { ok: false; reason: "UNSUPPORTED_TYPE" | "BAD_TIMESTAMP" | "MISSING_ID" | "MISSING_PERMALINK" | "NOT_FEED" };

/** A video file cannot be the src of an image tag. Official thumbnails and image files can. */
export function isDisplayableImageUrl(url: string | null | undefined): boolean {
  const raw = url?.trim();
  if (!raw) return false;
  let path = raw;
  try {
    path = new URL(raw).pathname;
  } catch {
    path = raw.split("?")[0];
  }
  const lower = path.toLowerCase();
  if (/\.(mp4|mov|m4v|webm)$/.test(lower)) return false;
  if (lower.includes("/o1/v/") || lower.includes("/v/t16/")) return false;
  return true;
}

/**
 * Image preview only. Videos use the official thumbnail, never the video file.
 * A missing image does not drop the post.
 */
export function previewUrl(
  mediaUrl?: string | null,
  thumbnailUrl?: string | null,
  mediaType?: IgMediaType | null,
): string | null {
  if (mediaType === "VIDEO") {
    const thumb = thumbnailUrl?.trim();
    return thumb && isDisplayableImageUrl(thumb) ? thumb : null;
  }
  const full = mediaUrl?.trim();
  if (full && isDisplayableImageUrl(full)) return full;
  const thumb = thumbnailUrl?.trim();
  return thumb && isDisplayableImageUrl(thumb) ? thumb : null;
}

/** First image that can be shown. Video files in the child list are not covers. */
export function coverImageUrl(thumbnailUrl?: string | null, childUrls?: string[] | null): string | null {
  if (isDisplayableImageUrl(thumbnailUrl)) return thumbnailUrl!.trim();
  for (const child of childUrls ?? []) {
    if (isDisplayableImageUrl(child)) return child;
  }
  return null;
}

/**
 * Graph sends an offset, usually +0000 and sometimes +0900.
 * A value with no zone is rejected. Treating those digits as UTC would invent a time.
 */
export function parseIgTimestamp(raw: string | undefined): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!/(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(trimmed)) return null;
  const normalized = trimmed.replace(/([+-]\d{2})(\d{2})$/, "$1:$2");
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Korean wall clock for a stored UTC instant. This does not change the stored value. */
export function formatInstagramTime(value: Date | string, locale: "ko-KR" | "en-US" = "ko-KR"): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(locale, {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

/**
 * Feed images, videos, reels, and carousels are kept.
 * Stories and ads are skipped. A post with no media_url stays, using thumbnail_url
 * when Graph provides one, and permalink is always the link back to the original post.
 */
export function mapGraphMedia(raw: IgGraphMedia): MapResult {
  if (!raw?.id) return { ok: false, reason: "MISSING_ID" };
  if (raw.media_type !== "IMAGE" && raw.media_type !== "VIDEO" && raw.media_type !== "CAROUSEL_ALBUM") {
    return { ok: false, reason: "UNSUPPORTED_TYPE" };
  }
  if (raw.media_product_type === "STORY" || raw.media_product_type === "AD") {
    return { ok: false, reason: "NOT_FEED" };
  }
  const publishedAt = parseIgTimestamp(raw.timestamp);
  if (!publishedAt) return { ok: false, reason: "BAD_TIMESTAMP" };
  const permalink = raw.permalink?.trim();
  if (!permalink) return { ok: false, reason: "MISSING_PERMALINK" };

  const childUrls =
    raw.media_type === "CAROUSEL_ALBUM"
      ? (raw.children?.data ?? [])
          .map((child) => previewUrl(child.media_url, child.thumbnail_url, child.media_type))
          .filter((url): url is string => Boolean(url))
      : [];

  const caption = raw.caption?.trim() ? raw.caption : null;
  return {
    ok: true,
    media: {
      externalMediaId: raw.id,
      permalink,
      publishedAt,
      mediaType: raw.media_type,
      caption,
      hashtags: parseHashtags(caption),
      mediaUrl: previewUrl(raw.media_url, raw.thumbnail_url, raw.media_type),
      childUrls,
    },
  };
}
