import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { communityBoardKey } from "@/lib/community/rooms";

describe("community rooms", () => {
  it("keeps three board keys", () => {
    expect(communityBoardKey("reading")).toBe("reading");
    expect(communityBoardKey("general")).toBe("general");
    expect(communityBoardKey(null)).toBe("topic");
  });

  it("shows the reading group beside the renamed topic room", () => {
    const shell = readFileSync("app/components/community/BoardShell.tsx", "utf8");
    const rooms = readFileSync("lib/community/rooms.ts", "utf8");
    const store = readFileSync("lib/community/boardStore.ts", "utf8");
    expect(shell).toContain("copy.readingBoard");
    expect(shell).toContain("copy.writeReview");
    expect(shell).toContain("copy.topics");
    expect(rooms).toContain("rebepoq 주제");
    expect(rooms).toContain("예술 독서 모임");
    expect(store).toContain("ensureCommunityRooms");
    expect(store).toContain("자유게시판");
  });
});
