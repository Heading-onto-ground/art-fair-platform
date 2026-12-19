import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { adminBoardId } from "@/lib/community/adminDesk";

describe("admin community desk", () => {
  it("normalizes board filters without hardcoded category keys", () => {
    expect(adminBoardId(null)).toBe("all");
    expect(adminBoardId("all")).toBe("all");
    expect(adminBoardId(" board-1 ")).toBe("board-1");
  });

  it("loads admin menus from CommunityBoard, not the old category forum", () => {
    const page = readFileSync("app/admin/community/page.tsx", "utf8");
    const desk = readFileSync("lib/community/adminDesk.ts", "utf8");
    const route = readFileSync("app/api/admin/community/posts/route.ts", "utf8");
    const service = readFileSync("lib/community/service.ts", "utf8");

    expect(page).toContain("/api/admin/community/posts");
    expect(page).toContain("board.name");
    expect(page).not.toContain("find_collab");
    expect(page).not.toContain("art_chat");
    expect(page).not.toContain("meetup");
    expect(page).not.toContain("콜라보 찾기");
    expect(page).not.toContain("아트 챗");
    expect(page).not.toContain("밋업");
    expect(page).not.toContain("/api/community/posts");

    expect(page).toContain("hide-post");
    expect(page).toContain("unhide-post");
    expect(page).toContain("delete-post");
    expect(page).toContain("delete-comment");
    expect(page).toContain("/api/admin/community");

    expect(desk).toContain("ensureLegacyBoards");
    expect(desk).toContain("communityBoard.findMany");
    expect(desk).toContain("hidden: post.hidden");
    expect(route).toContain("getAdminSession");
    expect(service).toContain('action === "delete-post"');
  });
});
