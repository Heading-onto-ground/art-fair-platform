import { releasedImageUrl, storeArtworkImage } from "@/lib/artworkStorage";
import { COMMUNITY_IMAGE_LIMIT } from "@/lib/community/imageLimit";
import { validateCommunityImage } from "@/lib/community/policy";

export { COMMUNITY_IMAGE_LIMIT };

export function visiblePostImages(imageUrls: unknown, imageUrl: string | null | undefined): string[] {
  const list = Array.isArray(imageUrls) ? imageUrls : [];
  const released = list
    .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    .map((item) => releasedImageUrl(item.trim(), false))
    .filter((item): item is string => Boolean(item));
  if (released.length > 0) return released.slice(0, COMMUNITY_IMAGE_LIMIT);
  const single = releasedImageUrl(imageUrl, false);
  return single ? [single] : [];
}

/** Undefined means the client did not send an image change. */
export function requestedCommunityImages(body: Record<string, unknown>): unknown[] | undefined {
  if (Array.isArray(body.imageUrls)) return body.imageUrls;
  if (Object.prototype.hasOwnProperty.call(body, "imageUrl")) {
    if (body.imageUrl == null || body.imageUrl === "") return [];
    return [body.imageUrl];
  }
  return undefined;
}

export async function storeCommunityPostImages(
  userId: string,
  inputs: unknown[],
  existing: string[] = [],
): Promise<{ ok: true; urls: string[] } | { ok: false; error: string }> {
  const cleaned = inputs.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
  if (cleaned.length > COMMUNITY_IMAGE_LIMIT) return { ok: false, error: "too many images" };
  const known = new Set(existing.map((item) => item.trim()).filter(Boolean));
  const urls: string[] = [];
  for (const item of cleaned) {
    const trimmed = item.trim();
    if (known.has(trimmed)) {
      urls.push(trimmed);
      continue;
    }
    const image = validateCommunityImage(trimmed);
    if (!image.ok) return image;
    const stored = await storeArtworkImage(userId, image.value, { disclosure: "private" });
    if (!stored.ok) return stored;
    urls.push(stored.url);
  }
  return { ok: true, urls };
}
