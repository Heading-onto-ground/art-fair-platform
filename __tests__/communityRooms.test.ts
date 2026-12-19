import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { communityBoardKey, currentRoomTopic } from "@/lib/community/rooms";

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
    const admin = readFileSync("app/admin/community/page.tsx", "utf8");
    expect(admin).toContain("rebepoq 주제");
    expect(admin).toContain("예술 독서 모임");
    expect(admin).toContain("자유게시판");
    expect(admin).toContain("책 제목");
    expect(admin).toContain("저자");
    expect(admin).toContain("표지 이미지");
    expect(admin).not.toContain("콜라보 찾기");
    expect(admin).not.toContain("아트 챗");
    expect(admin).not.toContain("밋업");
    expect(admin.toLowerCase()).not.toContain("slug");
    expect(shell).toContain("coverImage");
    expect(shell).toContain("bookAuthor");
  });

  it("picks the latest open book without dropping earlier records from the list", () => {
    const topics = [
      { room: "reading", status: "ARCHIVED", startsAt: "2026-11-01T00:00:00Z", title: "이전 책" },
      { room: "reading", status: "OPEN", startsAt: "2026-10-01T00:00:00Z", title: "오래된 공개 책" },
      { room: "reading", status: "OPEN", startsAt: "2026-12-01T00:00:00Z", title: "이번 책" },
      { room: "topic", status: "OPEN", startsAt: "2026-12-02T00:00:00Z", title: "주제" },
    ];
    expect(currentRoomTopic(topics, "reading")?.title).toBe("이번 책");
    expect(currentRoomTopic(topics, "topic")?.title).toBe("주제");
    expect(topics).toHaveLength(4);
  });
});
