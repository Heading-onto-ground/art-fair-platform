import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  classifyCommunityPost,
  communityText,
  extraTopicText,
  formatTopicPeriod,
} from "@/lib/community/copy";
import { cachedTranslation, rememberTranslation } from "@/lib/translateApi";

describe("community simplification", () => {
  it("keeps the rebepoq topic, the reading group, and the general board", () => {
    expect(communityText("ko").topics).toBe("rebepoq 주제");
    expect(communityText("ko").readingBoard).toBe("예술 독서 모임");
    expect(communityText("ko").generalBoard).toBe("자유게시판");
    expect(communityText("ko").currentTopic).toBe("이번 주제");
    expect(communityText("ko").currentBook).toBe("이번 책");
    expect(communityText("ko").writeReview).toBe("독후감");
    expect(communityText("ko").newPost).toBe("글쓰기");
    expect(communityText("ko").write).toBe("글쓰기");
    expect(communityText("en").topics).toBe("rebepoq Topic");
    expect(communityText("en").readingBoard).toBe("Art reading group");
    expect(communityText("en").generalBoard).toBe("General Discussion");
    expect(communityText("en").newPost).toBe("Write Post");
  });

  it("shows an admin date and does not repeat the same title as the description", () => {
    const title = "나는 왜 지금 여기에 모여 있는가";
    expect(extraTopicText(title, title, title)).toBe("");
    expect(extraTopicText(title, "따로 적은 설명", title)).toBe("따로 적은 설명");
    const period = formatTopicPeriod("2026-12-06T16:00:00.000Z", "2027-01-07T14:50:00.000Z", "ko");
    expect(period).toContain("2026년");
    expect(period).toContain("12월 6일");
    expect(period).toContain("2027년");
    expect(period).toContain("1월 7일");
    expect(formatTopicPeriod(null, null, "ko")).toBe("");
  });

  it("preserves topic and general posts and only deletes the other boards", () => {
    expect(classifyCommunityPost({
      topicId: "topic",
      topicStatus: "SUBMISSION",
      boardName: "나는 왜 지금 여기에 모여 있는가",
      boardType: "DISCUSSION",
      boardStatus: "ACTIVE",
    })).toBe("preserve-topic");
    expect(classifyCommunityPost({
      topicId: null,
      topicStatus: null,
      boardName: "자유게시판",
      boardType: "DISCUSSION",
      boardStatus: "ACTIVE",
    })).toBe("preserve-general");
    expect(classifyCommunityPost({
      topicId: null,
      topicStatus: null,
      boardName: "토론",
      boardType: "DISCUSSION",
      boardStatus: "ACTIVE",
    })).toBe("delete-discussion");
    expect(classifyCommunityPost({
      topicId: "topic",
      topicStatus: "OPEN",
      boardName: "작품",
      boardType: "ARTWORK",
      boardStatus: "ACTIVE",
    })).toBe("delete-artwork");
    expect(classifyCommunityPost({
      topicId: "old",
      topicStatus: "ARCHIVED",
      boardName: "지난 주제",
      boardType: "DISCUSSION",
      boardStatus: "ACTIVE",
    })).toBe("delete-archive");
  });

  it("reuses a translation instead of calling the provider again", () => {
    rememberTranslation("가성비에 대한 단상", "en", "auto", { translated: "A note on value" });
    expect(cachedTranslation("가성비에 대한 단상", "en", "auto")?.translated).toBe("A note on value");
  });

  it("removes the old board menus from the community screens", () => {
    const shell = readFileSync("app/components/community/BoardShell.tsx", "utf8");
    const chrome = readFileSync("app/components/community/CommunityChrome.tsx", "utf8");
    const topic = readFileSync("app/components/community/TopicScreen.tsx", "utf8");
    expect(shell).not.toContain("이전 자유게시판");
    expect(shell).not.toContain("주제 참여 작품");
    expect(shell).not.toContain("아직 제출된 작품이 없습니다");
    expect(shell).toContain("copy.currentTopic");
    expect(shell).toContain("copy.write");
    expect(chrome).not.toContain("/community/works");
    expect(chrome).not.toContain("/community/archive");
    expect(chrome).not.toContain("이전 자유게시판");
    expect(topic).not.toContain("주제 참여 작품");
    expect(topic).not.toContain("작품 제출");
  });
});
