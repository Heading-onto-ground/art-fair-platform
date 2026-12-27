export type MediaSupportFlag = "yes" | "partial" | "UNVERIFIED";

type MediaSample = {
  media_type?: string;
  children?: { data?: unknown[] };
};

/** A sample that never contained CAROUSEL_ALBUM does not prove the type is unsupported. */
export function carouselSupport(rows: MediaSample[], carouselChildrenOk: boolean): MediaSupportFlag {
  const saw = rows.some((row) => row.media_type === "CAROUSEL_ALBUM");
  if (!saw) return "UNVERIFIED";
  if (carouselChildrenOk) return "yes";
  return "partial";
}

export function typeSupport(count: number, requiredFieldsOk: boolean): MediaSupportFlag {
  if (count <= 0) return "UNVERIFIED";
  return requiredFieldsOk ? "yes" : "partial";
}
