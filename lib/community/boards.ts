import { sanitizeCommunityText } from "@/lib/community/policy";
import type { CommunityViewer } from "@/lib/community/policy";

export const BOARD_TYPES = ["GROUP", "DISCUSSION", "ARTWORK", "ANNOUNCEMENT"] as const;
export const BOARD_VISIBILITIES = ["PUBLIC", "ARTISTS", "ADMIN"] as const;
export const BOARD_WRITE_POLICIES = ["ARTISTS", "ADMIN"] as const;
export const BOARD_STATUSES = ["ACTIVE", "HIDDEN", "ARCHIVED"] as const;

export type BoardType = (typeof BOARD_TYPES)[number];
export type BoardVisibility = (typeof BOARD_VISIBILITIES)[number];
export type BoardWritePolicy = (typeof BOARD_WRITE_POLICIES)[number];
export type BoardStatus = (typeof BOARD_STATUSES)[number];

export type BoardNode = {
  id: string;
  parentId: string | null;
  name: string;
  boardType: BoardType;
  visibility: BoardVisibility;
  writePolicy: BoardWritePolicy;
  status: BoardStatus;
  sortOrder: number;
};

export function isBoardType(value: string): value is BoardType {
  return (BOARD_TYPES as readonly string[]).includes(value);
}

export function ancestorsOf(id: string, boards: BoardNode[]): BoardNode[] {
  const byId = new Map(boards.map((board) => [board.id, board]));
  const chain: BoardNode[] = [];
  const seen = new Set<string>();
  let current = byId.get(id);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    chain.push(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return chain.reverse();
}

export function boardReadable(id: string, boards: BoardNode[], viewer: CommunityViewer): boolean {
  const chain = ancestorsOf(id, boards);
  if (chain.length === 0 || chain[chain.length - 1]?.id !== id) return false;
  if (viewer.isAdmin) return true;
  for (const board of chain) {
    if (board.status === "HIDDEN") return false;
    if (board.visibility === "ADMIN") return false;
    if (board.visibility === "ARTISTS" && viewer.role !== "artist") return false;
  }
  return true;
}

export function boardWriteBlock(id: string, boards: BoardNode[], viewer: CommunityViewer): string | null {
  const board = boards.find((item) => item.id === id);
  if (!board || !boardReadable(id, boards, viewer)) return viewer.userId || viewer.isAdmin ? "forbidden" : "unauthorized";
  if (board.boardType === "GROUP") return "group";
  if (board.status === "ARCHIVED") return "archived";
  if (board.status === "HIDDEN" && !viewer.isAdmin) return "hidden";
  if (board.boardType === "ANNOUNCEMENT" || board.writePolicy === "ADMIN") {
    return viewer.isAdmin ? null : "admin only";
  }
  if (viewer.isAdmin) return null;
  if (!viewer.userId) return "unauthorized";
  if (viewer.role !== "artist" && viewer.role !== "curator") return "artists only";
  return null;
}

export function parentMoveError(id: string, parentId: string | null, boards: BoardNode[]): string | null {
  if (parentId === id) return "self parent";
  if (!parentId) return null;
  const parent = boards.find((board) => board.id === parentId);
  if (!parent) return "parent not found";
  if (parent.boardType !== "GROUP") return "parent must be a group";
  const descendants = new Set<string>();
  const walk = (current: string) => {
    for (const board of boards) {
      if (board.parentId === current && !descendants.has(board.id)) {
        descendants.add(board.id);
        walk(board.id);
      }
    }
  };
  walk(id);
  if (descendants.has(parentId)) return "cycle";
  return null;
}

export function canDeleteBoard(input: { childCount: number; postCount: number; submissionCount: number }): boolean {
  return input.childCount === 0 && input.postCount === 0 && input.submissionCount === 0;
}

export function reorderSiblings(idsInOrder: string[], id: string, direction: "up" | "down"): string[] {
  const next = [...idsInOrder];
  const index = next.indexOf(id);
  const swap = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || swap < 0 || swap >= next.length) return next;
  const current = next[index];
  const neighbor = next[swap];
  if (current == null || neighbor == null) return next;
  next[index] = neighbor;
  next[swap] = current;
  return next;
}

export function validateBoardInput(input: Record<string, unknown>): {
  ok: true;
  value: {
    name: string;
    description: string;
    boardType: BoardType;
    visibility: BoardVisibility;
    writePolicy: BoardWritePolicy;
    parentId: string | null;
  };
} | { ok: false; error: string } {
  const name = sanitizeCommunityText(input.name, 120);
  if (!name) return { ok: false, error: "name required" };
  const boardType = String(input.boardType ?? "");
  if (!isBoardType(boardType)) return { ok: false, error: "invalid board type" };
  const visibility = String(input.visibility ?? "PUBLIC");
  if (!(BOARD_VISIBILITIES as readonly string[]).includes(visibility)) return { ok: false, error: "invalid visibility" };
  const writePolicy = String(input.writePolicy ?? (boardType === "ANNOUNCEMENT" ? "ADMIN" : "ARTISTS"));
  if (!(BOARD_WRITE_POLICIES as readonly string[]).includes(writePolicy)) return { ok: false, error: "invalid write policy" };
  const parentId = typeof input.parentId === "string" && input.parentId.trim() ? input.parentId.trim() : null;
  return {
    ok: true,
    value: {
      name,
      description: sanitizeCommunityText(input.description, 2000),
      boardType,
      visibility: visibility as BoardVisibility,
      writePolicy: boardType === "ANNOUNCEMENT" ? "ADMIN" : writePolicy as BoardWritePolicy,
      parentId,
    },
  };
}
