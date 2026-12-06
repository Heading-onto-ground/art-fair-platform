/**
 * Graph timestamp handling copied from the existing Instagram sync work.
 * A value with no zone is rejected. Digits alone are not treated as UTC.
 */

const CONFIRMED_CATALOG_MISREAD: Record<string, { wrong: string; utc: string }> = {
  "Dge8dMcB-Vt": {
    wrong: "2026-12-03T01:44:56.000Z",
    utc: "2026-12-03T10:44:56.000Z",
  },
};

export function parseIgTimestamp(raw: string | undefined): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!/(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(trimmed)) return null;
  const normalized = trimmed.replace(/([+-]\d{2})(\d{2})$/, "$1:$2");
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** Reads TIMESTAMP WITHOUT TIME ZONE digits as UTC. Does not add a second offset. */
export function parseStoredUtcTimestamp(value: string): Date {
  const trimmed = value.trim();
  const normalized = trimmed.includes("T") ? trimmed : trimmed.replace(" ", "T");
  const zoned = /(?:z|[+-]\d{2}:?\d{2})$/i.test(normalized) ? normalized : `${normalized}Z`;
  return new Date(zoned);
}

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
 * The isolated row for this one post stores 2026-12-03 10:44:56.
 * The catalog copy 01:44:56Z is that instant read as Korea time and labeled Z.
 * Other posts stay unchanged until their Graph timestamps are on record.
 */
export function confirmedPublishInstant(id: string, stored: string): string {
  const known = CONFIRMED_CATALOG_MISREAD[id];
  if (known && stored === known.wrong) return known.utc;
  return stored;
}
