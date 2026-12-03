type KeywordMatchCall = {
  country: string;
  theme: string;
  city: string;
  galleryDescription?: string;
};

export type ScoreBreakdown = { country: number; genre: number; city: number; bio: number; total: number };

function normalizeCountry(input: string): string {
  const v = String(input || "").trim();
  if (!v) return v;
  const compact = v.replace(/\s+/g, "").toLowerCase();
  if (compact === "대한민국" || compact === "한국" || compact === "southkorea" || compact === "republicofkorea") {
    return "한국";
  }
  return v;
}

/** Country, city, genre, and bio keyword score. Not shown in the product UI. */
export function computeMatchScore(profile: any, oc: KeywordMatchCall): ScoreBreakdown {
  const result: ScoreBreakdown = { country: 0, genre: 0, city: 0, bio: 0, total: 0 };
  if (!profile) return result;
  if (profile.country && normalizeCountry(profile.country) === normalizeCountry(oc.country)) result.country = 35;
  const genre = String(profile.genre || "").toLowerCase().trim();
  if (genre) {
    const haystack = `${oc.theme} ${oc.galleryDescription || ""}`.toLowerCase();
    const words = genre.split(/\s+/).filter((w: string) => w.length > 2);
    const matched = words.filter((w: string) => haystack.includes(w));
    if (matched.length > 0) result.genre = Math.round(40 * matched.length / Math.max(words.length, 1));
  }
  if (profile.city && oc.city && profile.city.toLowerCase() === oc.city.toLowerCase()) result.city = 15;
  const bio = String(profile.bio || "").toLowerCase();
  if (bio) {
    const themeWords = oc.theme.toLowerCase().split(/\s+/).filter((w: string) => w.length > 3);
    if (themeWords.some((w: string) => bio.includes(w))) result.bio = 10;
  }
  result.total = Math.min(result.country + result.genre + result.city + result.bio, 100);
  return result;
}
