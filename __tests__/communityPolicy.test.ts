import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  activityFromIds,
  canReadSubmission,
  canReadTopic,
  communityWriteLimit,
  completionRate,
  communityAuthorIdentity,
  communityAuthorRole,
  discussBlock,
  duplicateArtworkSubmission,
  nextTopicRejoinRate,
  ownsCommunityRecord,
  resetCommunityWriteLimit,
  resolveNewArtworkFlags,
  sanitizeCommunityText,
  sevenDayReturnRate,
  sortTopicPosts,
  submissionBlock,
  topicsMayOverlap,
  usersDueDeadlineReminder,
  validateCommunityImage,
  slugifyTopic,
  validateReplyParent,
  validateTopicWrite,
  type TopicAccess,
} from "@/lib/community/policy";

const artist = { userId: "artist-1", role: "artist" as const, isAdmin: false };
const outsider = { userId: null, role: null, isAdmin: false };
const admin = { userId: null, role: null, isAdmin: true };
const openTopic: TopicAccess = { status: "OPEN", visibility: "PUBLIC" };

describe("community topic policy", () => {
  it("does not add a participation model or join flow", () => {
    const schema = readFileSync("prisma/schema.prisma", "utf8");
    const sql = readFileSync("prisma/sql/add-community-topics-v8.sql", "utf8");
    const screen = readFileSync("app/components/community/TopicScreen.tsx", "utf8");
    expect(schema).not.toMatch(/model CommunityParticipation/);
    expect(sql).not.toMatch(/CommunityParticipation/);
    expect(screen).not.toMatch(/참여하기|참여 신청|참여 취소/);
    expect(schema).toMatch(/model CommunityTopic/);
    expect(schema).toMatch(/model CommunityArtworkSubmission/);
    expect(topicsMayOverlap()).toBe(true);
  });

  it("lets a signed-in artist discuss an open topic without joining", () => {
    expect(discussBlock(openTopic, artist)).toBeNull();
    expect(discussBlock({ status: "DISCUSSION", visibility: "ARTISTS" }, artist)).toBeNull();
    expect(discussBlock(openTopic, { userId: "c1", role: "curator" })).toBeNull();
    expect(discussBlock({ status: "OPEN", visibility: "ARTISTS" }, { userId: "c1", role: "curator" })).toBe("forbidden");
    expect(submissionBlock({ status: "SUBMISSION", visibility: "PUBLIC" }, { userId: "c1", role: "curator" }, new Date("2026-12-02T00:00:00Z"))).toBe("artists only");
    expect(communityAuthorRole("curator")).toBe("curator");
    expect(communityAuthorIdentity({ userId: "c1", role: "curator" }, "Curator Kim")?.authorName).toBe("Curator Kim");
    expect(discussBlock(openTopic, { userId: "g1", role: "gallery" })).toBe("artists only");
    expect(canReadTopic(openTopic, outsider)).toBe(true);
    expect(discussBlock(openTopic, outsider)).toBe("unauthorized");
    expect(discussBlock({ status: "ARCHIVED", visibility: "PUBLIC" }, artist)).toBe("archived");
    expect(discussBlock({ status: "ARCHIVED", visibility: "ARTISTS" }, admin)).toBe("archived");
    expect(submissionBlock({ status: "ARCHIVED", visibility: "PUBLIC" }, artist, new Date("2026-12-02T00:00:00Z"))).toBe("submission closed");
    expect(canReadTopic({ status: "OPEN", visibility: "ARTISTS" }, { userId: "gallery-1", role: "gallery" })).toBe(false);
    expect(canReadSubmission(
      { artistUserId: "artist-2", publicConsent: false, status: "SUBMITTED" },
      { status: "OPEN", visibility: "ARTISTS" },
      outsider,
    )).toBe(false);
    expect(discussBlock({ status: "DRAFT", visibility: "PUBLIC" }, artist)).toBe("draft");
    expect(canReadTopic({ status: "DRAFT", visibility: "PUBLIC" }, outsider)).toBe(false);
    expect(canReadTopic({ status: "DRAFT", visibility: "ARTISTS" }, admin)).toBe(true);
    expect(canReadTopic({ status: "OPEN", visibility: "ARTISTS" }, outsider)).toBe(false);
  });

  it("checks the submission window, deadline, and duplicate artwork", () => {
    const now = new Date("2026-05-10T00:00:00Z");
    const topic: TopicAccess = {
      status: "SUBMISSION",
      visibility: "ARTISTS",
      submissionOpensAt: new Date("2026-05-01T00:00:00Z"),
      submissionDeadline: new Date("2026-05-20T00:00:00Z"),
    };
    expect(submissionBlock(topic, artist, now)).toBeNull();
    expect(submissionBlock(topic, artist, new Date("2026-05-21T00:00:00Z"))).toBe("submission deadline passed");
    expect(submissionBlock({ ...topic, status: "DISCUSSION" }, artist, now)).toBe("submission closed");
    expect(duplicateArtworkSubmission(["work-1"], "work-1")).toBe(true);
    expect(duplicateArtworkSubmission(["work-1"], "work-2")).toBe(false);
  });

  it("keeps portfolio publication and external consent separate", () => {
    expect(resolveNewArtworkFlags({ publicConsent: true })).toEqual({
      inPortfolio: false,
      isPublic: false,
      publicConsent: true,
      grantsExternalReuse: false,
    });
    expect(canReadSubmission({ artistUserId: "artist-1", publicConsent: false, status: "SUBMITTED" }, openTopic, outsider)).toBe(false);
    expect(canReadSubmission({ artistUserId: "artist-2", publicConsent: false, status: "SUBMITTED" }, openTopic, artist)).toBe(true);
    expect(canReadSubmission({ artistUserId: "artist-2", publicConsent: true, status: "SUBMITTED" }, openTopic, outsider)).toBe(true);
  });

  it("sorts by pinned notices and recency, not by likes", () => {
    const sorted = sortTopicPosts([
      { id: "liked", pinned: false, createdAt: 300, likeCount: 99 },
      { id: "new", pinned: false, createdAt: 400, likeCount: 0 },
      { id: "notice", pinned: true, createdAt: 100, likeCount: 0 },
    ]);
    expect(sorted.map((post) => post.id)).toEqual(["notice", "new", "liked"]);
  });

  it("strips markup and rejects unsafe images", () => {
    expect(sanitizeCommunityText("<script>alert(1)</script>hello", 100)).toBe("alert(1)hello");
    expect(sanitizeCommunityText("<img src=x onerror=alert(1)>", 100)).toBe("");
    expect(validateCommunityImage("data:image/svg+xml;base64,PHN2Zy8+").ok).toBe(false);
    expect(validateCommunityImage("javascript:alert(1)").ok).toBe(false);
    expect(validateCommunityImage("data:image/png;base64,aaaa").ok).toBe(true);
    expect(validateCommunityImage("x".repeat(1_800_001)).ok).toBe(false);
  });

  it("limits replies to one level and rate-limits writes", () => {
    expect(validateReplyParent({ postId: "p", parentId: "parent", hidden: false }, "p").ok).toBe(false);
    expect(validateReplyParent({ postId: "p", parentId: null, hidden: false }, "p").ok).toBe(true);
    resetCommunityWriteLimit("rate-user", "post");
    for (let i = 0; i < 8; i += 1) expect(communityWriteLimit("rate-user", "post").allowed).toBe(true);
    expect(communityWriteLimit("rate-user", "post").allowed).toBe(false);
  });

  it("counts artists from posts, comments, and submissions separately", () => {
    const counts = activityFromIds({
      postAuthorIds: ["a", "a", "b"],
      commentAuthorIds: ["b", "c"],
      submissionArtistIds: ["a", "d"],
    });
    expect(counts.postingArtists).toBe(2);
    expect(counts.commentingArtists).toBe(2);
    expect(counts.discussionArtists).toBe(3);
    expect(counts.submittingArtists).toBe(2);
    expect(counts.activeArtists).toBe(4);
    expect(counts.submissionRate).toBeCloseTo(2 / 3);
    expect(completionRate([{ status: "ARCHIVED", submissionCount: 1 }, { status: "ARCHIVED", submissionCount: 0 }])).toBe(0.5);
    expect(sevenDayReturnRate([
      { userId: "a", at: 0 },
      { userId: "a", at: 8 * 24 * 60 * 60 * 1000 },
      { userId: "b", at: 0 },
    ], 8 * 24 * 60 * 60 * 1000)).toBe(0.5);
    expect(nextTopicRejoinRate([{ topicId: "one", userId: "a" }])).toBeNull();
    expect(nextTopicRejoinRate([
      { topicId: "one", userId: "a" },
      { topicId: "two", userId: "a" },
      { topicId: "one", userId: "b" },
    ])).toBeCloseTo(1 / 2);
  });

  it("reminds only artists who already wrote, inside the deadline window", () => {
    const now = new Date("2026-06-01T00:00:00Z");
    const due = usersDueDeadlineReminder({
      now,
      deadline: new Date("2026-06-02T00:00:00Z"),
      activeUserIds: ["a", "a", "b"],
      alreadyNotifiedUserIds: ["b"],
    });
    expect(due).toEqual(["a"]);
    expect(usersDueDeadlineReminder({
      now,
      deadline: new Date("2026-07-01T00:00:00Z"),
      activeUserIds: ["a"],
      alreadyNotifiedUserIds: [],
    })).toEqual([]);
  });

  it("accepts overlapping topic dates and rejects a deadline before opening", () => {
    const first = validateTopicWrite({
      title: "Absence",
      description: "A pilot topic kept as a draft.",
      question: "When does absence feel present?",
      startsAt: "2026-06-01T00:00:00Z",
      discussionEndsAt: "2026-06-20T00:00:00Z",
      submissionOpensAt: "2026-06-10T00:00:00Z",
      submissionDeadline: "2026-07-01T00:00:00Z",
      status: "DRAFT",
      visibility: "ARTISTS",
    });
    const overlap = validateTopicWrite({
      title: "Boundary",
      description: "Another topic in the same weeks.",
      question: "Where does a person begin?",
      startsAt: "2026-06-05T00:00:00Z",
      status: "DRAFT",
    });
    expect(first.ok).toBe(true);
    expect(overlap.ok).toBe(true);
    const bad = validateTopicWrite({
      title: "Late",
      description: "Dates are reversed.",
      question: "Question",
      startsAt: "2026-06-01",
      submissionOpensAt: "2026-07-01",
      submissionDeadline: "2026-06-01",
    });
    expect(bad.ok).toBe(false);
    const book = validateTopicWrite({
      title: "시간의 향기",
      room: "reading",
      startsAt: "2026-12-11T00:00:00Z",
      discussionEndsAt: "2027-01-11T00:00:00Z",
      status: "OPEN",
      visibility: "PUBLIC",
    });
    expect(book.ok).toBe(true);
    if (book.ok) {
      expect(book.value.room).toBe("reading");
      expect(book.value.description).toBe("시간의 향기");
      expect(book.value.question).toBe("시간의 향기");
      expect(book.value.bookAuthor).toBeNull();
      expect(book.value.coverImage).toBeNull();
    }
    const authored = validateTopicWrite({
      title: "시간의 향기",
      bookAuthor: "한병철",
      room: "reading",
      description: "속도에 대한 책",
      startsAt: "2026-12-11T00:00:00Z",
      discussionEndsAt: "2027-01-11T00:00:00Z",
      status: "OPEN",
      visibility: "PUBLIC",
    });
    expect(authored.ok).toBe(true);
    if (authored.ok) expect(authored.value.bookAuthor).toBe("한병철");
  });

  it("builds a stable address slug from English or Korean titles", () => {
    expect(slugifyTopic("The Art Spirit")).toBe("the-art-spirit");
    expect(slugifyTopic("예술의 정신")).toBe("예술의-정신");
    expect(slugifyTopic("예술의 정신")).toBe(slugifyTopic("예술의   정신"));
    expect(slugifyTopic("!!!")).toBe("topic");
  });
});

describe("community author identity", () => {
  it("keeps the signed-in artist when an admin cookie is also present", () => {
    const both = { userId: "artist-1", role: "artist" as const, isAdmin: true };
    expect(communityAuthorIdentity(both, "Artist A")).toEqual({ authorId: "artist-1", authorName: "Artist A" });
    expect(ownsCommunityRecord("artist-1", both)).toBe(true);
    expect(ownsCommunityRecord("artist-2", both)).toBe(false);
  });

  it("names an admin-only session ROB and a member-only session from the profile", () => {
    expect(communityAuthorIdentity(admin, "Ignored")).toEqual({ authorId: "admin", authorName: "ROB" });
    expect(communityAuthorIdentity(artist, "Artist A")).toEqual({ authorId: "artist-1", authorName: "Artist A" });
    expect(communityAuthorIdentity(outsider, "Nobody")).toBeNull();
  });
});
