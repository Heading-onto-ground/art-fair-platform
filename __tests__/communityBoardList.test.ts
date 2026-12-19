import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  boardPageCount,
  boardSearchFilter,
  formatBoardDate,
  isNewBoardPost,
  nextBoardNumber,
  parseBoardListQuery,
  BOARD_PAGE_SIZE,
} from "@/lib/community/boardList";

const now = new Date("2026-12-08T08:30:00.000Z");

describe("community board list", () => {
  it("keeps a stable number and pages newest posts first", () => {
    expect(nextBoardNumber(null)).toBe(1);
    expect(nextBoardNumber(0)).toBe(1);
    expect(nextBoardNumber(3)).toBe(4);
    expect(BOARD_PAGE_SIZE).toBe(20);
    expect(boardPageCount(0)).toBe(1);
    expect(boardPageCount(20)).toBe(1);
    expect(boardPageCount(21)).toBe(2);
    expect(parseBoardListQuery({ page: "0", q: "  시간  ", field: "title" })).toEqual({ page: 1, q: "시간", field: "title" });
    expect(parseBoardListQuery({ page: "2", q: "", field: "nope" })).toEqual({ page: 2, q: "", field: "all" });
    expect(boardSearchFilter("author", "noas")).toEqual({ authorName: { contains: "noas", mode: "insensitive" } });
    expect(boardSearchFilter("all", "경계")?.OR).toHaveLength(2);
    expect(boardSearchFilter("title", "")).toBeNull();
  });

  it("shows the clock for today and a calendar date after that", () => {
    expect(formatBoardDate("2026-12-08T08:30:00.000Z", now)).toBe("17:30");
    expect(formatBoardDate("2026-12-07T03:00:00.000Z", now)).toBe("2026.12.07");
    expect(isNewBoardPost("2026-12-08T00:00:00.000Z", now)).toBe(true);
    expect(isNewBoardPost("2026-12-06T08:30:00.000Z", now)).toBe(false);
  });

  it("adds numbers and view counts without deleting posts", () => {
    const numbers = readFileSync("prisma/sql/add-community-board-list.sql", "utf8");
    const reading = readFileSync("prisma/sql/add-community-reading-room.sql", "utf8");
    const runtime = readFileSync("lib/prisma.ts", "utf8");
    expect(numbers).toContain(`ADD COLUMN IF NOT EXISTS "boardNumber"`);
    expect(numbers).toContain(`ADD COLUMN IF NOT EXISTS "viewCount"`);
    expect(numbers).not.toMatch(/DELETE FROM/i);
    expect(reading).toContain(`ADD COLUMN IF NOT EXISTS "bookAuthor"`);
    expect(reading).toContain(`ADD COLUMN IF NOT EXISTS "room"`);
    expect(runtime).not.toMatch(/\bALTER\s+TABLE\b/i);
    expect(runtime).not.toMatch(/\bCREATE\s+(UNIQUE\s+)?INDEX\b/i);
    const shell = readFileSync("app/components/community/BoardShell.tsx", "utf8");
    const write = readFileSync("app/community/write/page.tsx", "utf8");
    const edit = readFileSync("app/community/posts/[id]/edit/page.tsx", "utf8");
    expect(shell).not.toContain("PostImagePicker");
    expect(shell).not.toContain("<textarea");
    expect(shell).toContain("board-index");
    expect(shell).toContain("copy.numberColumn");
    expect(shell).toContain("/community/write?board=");
    expect(write).toContain("ComposeScreen");
    expect(edit).toContain("ComposeScreen");
  });
});
