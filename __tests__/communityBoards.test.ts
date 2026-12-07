import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  boardReadable,
  boardWriteBlock,
  canDeleteBoard,
  parentMoveError,
  reorderSiblings,
  validateBoardInput,
  type BoardNode,
} from "@/lib/community/boards";

const boards: BoardNode[] = [
  { id: "group", parentId: null, name: "Project", boardType: "GROUP", visibility: "PUBLIC", writePolicy: "ARTISTS", status: "ACTIVE", sortOrder: 0 },
  { id: "talk", parentId: "group", name: "Talk", boardType: "DISCUSSION", visibility: "ARTISTS", writePolicy: "ARTISTS", status: "ACTIVE", sortOrder: 0 },
  { id: "notice", parentId: null, name: "Notice", boardType: "ANNOUNCEMENT", visibility: "PUBLIC", writePolicy: "ADMIN", status: "ACTIVE", sortOrder: 1 },
  { id: "secret", parentId: null, name: "Secret", boardType: "DISCUSSION", visibility: "ADMIN", writePolicy: "ADMIN", status: "HIDDEN", sortOrder: 2 },
];

describe("community boards", () => {
  it("hides a child when an ancestor is private", () => {
    const hiddenParent = boards.map((board) => board.id === "group" ? { ...board, status: "HIDDEN" as const } : board);
    expect(boardReadable("talk", hiddenParent, { role: "artist", userId: "a" })).toBe(false);
    expect(boardReadable("talk", boards, { role: "artist", userId: "a" })).toBe(true);
    expect(boardReadable("talk", boards, { userId: null, role: null })).toBe(false);
    expect(boardReadable("secret", boards, { role: "artist", userId: "a" })).toBe(false);
    expect(boardReadable("secret", boards, { isAdmin: true })).toBe(true);
  });

  it("lets only an admin write an announcement and blocks groups", () => {
    expect(boardWriteBlock("notice", boards, { role: "artist", userId: "a" })).toBe("admin only");
    expect(boardWriteBlock("notice", boards, { isAdmin: true })).toBeNull();
    expect(boardWriteBlock("group", boards, { isAdmin: true })).toBe("group");
    expect(boardWriteBlock("talk", boards, { role: "artist", userId: "a" })).toBeNull();
    expect(boardWriteBlock("talk", boards, { role: "curator", userId: "c" })).toBe("forbidden");
    const publicTalk = boards.map((board) => board.id === "talk" ? { ...board, visibility: "PUBLIC" as const } : board);
    expect(boardWriteBlock("talk", publicTalk, { role: "curator", userId: "c" })).toBeNull();
    expect(boardWriteBlock("talk", publicTalk, { role: "gallery", userId: "g" })).toBe("artists only");
    expect(boardReadable("talk", publicTalk, { userId: null, role: null })).toBe(true);
    expect(boardWriteBlock("talk", publicTalk, { userId: null, role: null })).toBe("unauthorized");
    expect(boardReadable("notice", boards, { userId: null, role: null })).toBe(true);
    expect(boardReadable("secret", boards, { userId: null, role: null })).toBe(false);
  });

  it("rejects a cycle, a self parent, and a parent that cannot hold children", () => {
    expect(parentMoveError("group", "talk", boards)).toBe("parent must be a group");
    expect(parentMoveError("group", "group", boards)).toBe("self parent");
    const nested = [
      ...boards,
      { id: "month", parentId: "group", name: "Month", boardType: "GROUP" as const, visibility: "PUBLIC" as const, writePolicy: "ARTISTS" as const, status: "ACTIVE" as const, sortOrder: 1 },
    ];
    expect(parentMoveError("group", "month", nested)).toBe("cycle");
    expect(parentMoveError("talk", "group", boards)).toBeNull();
  });

  it("deletes only an empty board and reorders by one step", () => {
    expect(canDeleteBoard({ childCount: 0, postCount: 0, submissionCount: 0 })).toBe(true);
    expect(canDeleteBoard({ childCount: 1, postCount: 0, submissionCount: 0 })).toBe(false);
    expect(canDeleteBoard({ childCount: 0, postCount: 2, submissionCount: 0 })).toBe(false);
    expect(reorderSiblings(["a", "b", "c"], "b", "up")).toEqual(["b", "a", "c"]);
    expect(reorderSiblings(["a", "b", "c"], "a", "up")).toEqual(["a", "b", "c"]);
  });

  it("keeps the create form to the fields an admin actually sets", () => {
    const result = validateBoardInput({ name: "  새 게시판  ", boardType: "DISCUSSION", visibility: "PUBLIC", parentId: "" });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.name).toBe("새 게시판");
      expect(result.value.parentId).toBeNull();
    }
    expect(validateBoardInput({ name: "x", boardType: "ROOM" }).ok).toBe(false);
  });

  it("keeps example project names out of the menu seed and the community screen", () => {
    const store = readFileSync("lib/community/boardStore.ts", "utf8");
    const screen = readFileSync("app/components/community/BoardShell.tsx", "utf8");
    const page = readFileSync("app/community/page.tsx", "utf8");
    expect(store).not.toMatch(/르비에포크|부재|길바닥/);
    expect(store).toContain("자유게시판");
    expect(store).toMatch(/name: "자유게시판"[\s\S]*?visibility: "PUBLIC"/);
    expect(screen).not.toMatch(/참여하기|참여 신청|참여 취소/);
    expect(page).toContain("BoardShell");
    expect(screen).toContain("board-menu-toggle");
  });
});
