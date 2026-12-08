export const BOARD_PAGE_SIZE = 20;
export const BOARD_NEW_WINDOW_MS = 24 * 60 * 60 * 1000;
const BOARD_ZONE = "Asia/Seoul";

export type BoardSearchField = "all" | "title" | "content" | "author";

export function parseBoardListQuery(input: { page?: string | null; q?: string | null; field?: string | null }) {
  const parsed = Number.parseInt(input.page || "1", 10);
  const page = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
  const q = (input.q ?? "").trim().slice(0, 80);
  const field: BoardSearchField = input.field === "title" || input.field === "content" || input.field === "author"
    ? input.field
    : "all";
  return { page, q, field };
}

export function boardSearchFilter(field: BoardSearchField, q: string) {
  if (!q) return null;
  const contains = { contains: q, mode: "insensitive" as const };
  if (field === "title") return { title: contains };
  if (field === "content") return { content: contains };
  if (field === "author") return { authorName: contains };
  return { OR: [{ title: contains }, { content: contains }] };
}

export function boardPageCount(total: number, pageSize = BOARD_PAGE_SIZE): number {
  if (!Number.isFinite(total) || total <= 0) return 1;
  return Math.ceil(total / pageSize);
}

export function nextBoardNumber(currentMax: number | null | undefined): number {
  const max = Number(currentMax ?? 0);
  if (!Number.isFinite(max) || max < 1) return 1;
  return Math.floor(max) + 1;
}

function seoulParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: BOARD_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const read = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const hour = read("hour") === "24" ? "00" : read("hour");
  return { year: read("year"), month: read("month"), day: read("day"), hour, minute: read("minute") };
}

export function formatBoardDate(value: string | number | Date, now: Date = new Date()): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const posted = seoulParts(date);
  const today = seoulParts(now);
  if (posted.year === today.year && posted.month === today.month && posted.day === today.day) {
    return `${posted.hour}:${posted.minute}`;
  }
  return `${posted.year}.${posted.month}.${posted.day}`;
}

export function isNewBoardPost(value: string | number | Date, now: Date = new Date()): boolean {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  const age = now.getTime() - date.getTime();
  return age >= 0 && age < BOARD_NEW_WINDOW_MS;
}
