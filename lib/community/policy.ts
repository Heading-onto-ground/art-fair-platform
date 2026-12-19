import { consumeRateLimit, clearRateLimit } from "@/lib/rateLimit";
import { sanitizeText } from "@/lib/sanitize";

export const TOPIC_STATUSES = ["DRAFT", "OPEN", "DISCUSSION", "CREATION", "SUBMISSION", "ARCHIVED"] as const;
export const TOPIC_VISIBILITIES = ["PUBLIC", "MEMBERS", "ARTISTS"] as const;
export const POST_KINDS = [
  "DISCUSSION",
  "QUESTION",
  "WORK_IN_PROGRESS",
  "ARTIST_STATEMENT",
  "REFERENCE",
  "ANNOUNCEMENT",
] as const;
export const ARTIST_POST_KINDS = POST_KINDS.filter((kind) => kind !== "ANNOUNCEMENT");
export const REPORT_REASONS = ["spam", "harassment", "copyright", "other"] as const;
export const SUBMISSION_STATUSES = ["SUBMITTED", "HIDDEN", "WITHDRAWN"] as const;

export type TopicStatus = (typeof TOPIC_STATUSES)[number];
export type TopicVisibility = (typeof TOPIC_VISIBILITIES)[number];
export type PostKind = (typeof POST_KINDS)[number];

export type CommunityViewer = {
  userId?: string | null;
  role?: "artist" | "gallery" | "curator" | null;
  isAdmin?: boolean;
};

export type TopicAccess = {
  status: TopicStatus;
  visibility: TopicVisibility;
  submissionOpensAt?: Date | null;
  submissionDeadline?: Date | null;
};

const ACTIVE_STATUSES: TopicStatus[] = ["OPEN", "DISCUSSION", "CREATION", "SUBMISSION"];
const MAX_COMMUNITY_IMAGE_LENGTH = 1_800_000;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"]);

export function isTopicStatus(value: string): value is TopicStatus {
  return (TOPIC_STATUSES as readonly string[]).includes(value);
}

export function isTopicVisibility(value: string): value is TopicVisibility {
  return (TOPIC_VISIBILITIES as readonly string[]).includes(value);
}

export function isPostKind(value: string): value is PostKind {
  return (POST_KINDS as readonly string[]).includes(value);
}

export function sanitizeCommunityText(input: unknown, maxLength: number): string {
  if (typeof input !== "string") return "";
  return sanitizeText(input, maxLength).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
}

export function validateCommunityImage(value: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof value !== "string") return { ok: false, error: "invalid image" };
  const trimmed = value.trim();
  if (!trimmed) return { ok: false, error: "image required" };
  if (trimmed.length > MAX_COMMUNITY_IMAGE_LENGTH) return { ok: false, error: "image too large" };
  if (/^javascript:/i.test(trimmed) || /^data:text/i.test(trimmed) || /^data:image\/svg/i.test(trimmed)) {
    return { ok: false, error: "unsupported image type" };
  }
  if (/^https?:\/\//i.test(trimmed)) {
    if (trimmed.length > 2048) return { ok: false, error: "image url too long" };
    return { ok: true, value: trimmed };
  }
  if (!trimmed.startsWith("data:image/")) return { ok: false, error: "invalid image format" };
  const semi = trimmed.indexOf(";");
  const mime = trimmed.slice(5, semi).toLowerCase();
  if (!ALLOWED_IMAGE_TYPES.has(mime) || !trimmed.slice(semi).startsWith(";base64,")) {
    return { ok: false, error: "unsupported image type" };
  }
  return { ok: true, value: trimmed };
}

export function slugifyTopic(input: string): string {
  const base = input
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{Script=Hangul}a-z0-9]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/^-+|-+$/g, "");
  return base || "topic";
}

export function parseCommunityDate(value: unknown): Date | null {
  if (value == null || value === "") return null;
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

export function parseArtworkYear(value: unknown): number | null {
  if (value == null || value === "") return null;
  const year = Number(value);
  if (!Number.isInteger(year) || year < 1000 || year > 2100) return null;
  return year;
}

export type TopicWrite = {
  title: string;
  description: string;
  question: string;
  slug: string;
  coverImage: string | null;
  bookAuthor: string | null;
  startsAt: Date;
  discussionEndsAt: Date | null;
  submissionOpensAt: Date | null;
  submissionDeadline: Date | null;
  participationNote: string | null;
  allowedMedia: string | null;
  visibility: TopicVisibility;
  status: TopicStatus;
  room: "topic" | "reading";
};

export function validateTopicWrite(input: Record<string, unknown>): { ok: true; value: TopicWrite } | { ok: false; error: string } {
  const room = input.room === "reading" ? "reading" : "topic";
  const title = sanitizeCommunityText(input.title, 160);
  const description = sanitizeCommunityText(input.description, 5000) || (room === "reading" ? title : "");
  const question = sanitizeCommunityText(input.question, 500) || (room === "reading" ? title : "");
  if (!title || !description || !question) {
    return { ok: false, error: "title, description, and question are required" };
  }
  const status = String(input.status ?? "DRAFT");
  const visibility = String(input.visibility ?? "ARTISTS");
  if (!isTopicStatus(status)) return { ok: false, error: "invalid status" };
  if (!isTopicVisibility(visibility)) return { ok: false, error: "invalid visibility" };
  const startsAt = parseCommunityDate(input.startsAt);
  if (!startsAt) return { ok: false, error: "start date is required" };
  const discussionEndsAt = parseCommunityDate(input.discussionEndsAt);
  const submissionOpensAt = parseCommunityDate(input.submissionOpensAt);
  const submissionDeadline = parseCommunityDate(input.submissionDeadline);
  if (input.discussionEndsAt && !discussionEndsAt) return { ok: false, error: "invalid discussion end" };
  if (input.submissionOpensAt && !submissionOpensAt) return { ok: false, error: "invalid submission open date" };
  if (input.submissionDeadline && !submissionDeadline) return { ok: false, error: "invalid submission deadline" };
  if (discussionEndsAt && discussionEndsAt < startsAt) return { ok: false, error: "discussion end is before start" };
  if (submissionOpensAt && submissionDeadline && submissionDeadline < submissionOpensAt) {
    return { ok: false, error: "deadline is before submission open" };
  }
  let coverImage: string | null = null;
  if (typeof input.coverImage === "string" && input.coverImage.trim()) {
    const image = validateCommunityImage(input.coverImage);
    if (!image.ok) return image;
    coverImage = image.value;
  }
  const bookAuthor = sanitizeCommunityText(input.bookAuthor, 160) || null;
  const slugSource = sanitizeCommunityText(input.slug, 80) || title;
  return {
    ok: true,
    value: {
      title,
      description,
      question,
      slug: slugifyTopic(slugSource),
      coverImage,
      bookAuthor,
      startsAt,
      discussionEndsAt,
      submissionOpensAt,
      submissionDeadline,
      participationNote: sanitizeCommunityText(input.participationNote, 2000) || null,
      allowedMedia: sanitizeCommunityText(input.allowedMedia, 240) || null,
      visibility,
      status,
      room,
    },
  };
}

export function topicsMayOverlap(): true {
  return true;
}

export function canReadTopic(topic: TopicAccess, viewer: CommunityViewer): boolean {
  if (viewer.isAdmin) return true;
  if (topic.status === "DRAFT") return false;
  if (topic.visibility === "PUBLIC") return true;
  if (topic.visibility === "MEMBERS") return Boolean(viewer.userId);
  if (topic.visibility === "ARTISTS") return viewer.role === "artist";
  return false;
}

export function discussBlock(topic: TopicAccess, viewer: CommunityViewer): string | null {
  if (topic.status === "ARCHIVED") return "archived";
  if (topic.status === "DRAFT") return viewer.isAdmin ? null : "draft";
  if (!viewer.isAdmin && !canReadTopic(topic, viewer)) return viewer.userId ? "forbidden" : "unauthorized";
  if (viewer.isAdmin) return null;
  if (!viewer.userId) return "unauthorized";
  if (viewer.role !== "artist" && viewer.role !== "curator") return "artists only";
  if (!ACTIVE_STATUSES.includes(topic.status)) return "read only";
  return null;
}

export function submissionBlock(topic: TopicAccess, viewer: CommunityViewer, now: Date): string | null {
  if (!viewer.userId) return "unauthorized";
  if (viewer.role !== "artist") return "artists only";
  if (!canReadTopic(topic, viewer)) return "forbidden";
  if (topic.status !== "CREATION" && topic.status !== "SUBMISSION") return "submission closed";
  if (topic.submissionOpensAt && now < topic.submissionOpensAt) return "submission not open";
  if (topic.submissionDeadline && now > topic.submissionDeadline) return "submission deadline passed";
  return null;
}

export function duplicateArtworkSubmission(existingArtworkIds: string[], artworkId: string): boolean {
  return existingArtworkIds.includes(artworkId);
}

export function resolveNewArtworkFlags(input: { inPortfolio?: unknown; publicConsent?: unknown }) {
  return {
    inPortfolio: input.inPortfolio === true,
    isPublic: false,
    publicConsent: input.publicConsent === true,
    grantsExternalReuse: false as const,
  };
}

export function canReadSubmission(
  submission: { artistUserId: string; publicConsent: boolean; status: string },
  topic: TopicAccess,
  viewer: CommunityViewer,
): boolean {
  if (!canReadTopic(topic, viewer)) return false;
  if (submission.status === "WITHDRAWN") return false;
  if (submission.status === "HIDDEN" && viewer.userId !== submission.artistUserId && !viewer.isAdmin) return false;
  if (viewer.isAdmin || viewer.userId === submission.artistUserId) return true;
  if (viewer.role === "artist") return true;
  return submission.publicConsent === true;
}

export function canReadPost(
  post: { authorId: string; hidden: boolean },
  topic: TopicAccess | null,
  viewer: CommunityViewer,
): boolean {
  if (topic && !canReadTopic(topic, viewer)) return false;
  if (post.hidden && viewer.userId !== post.authorId && !viewer.isAdmin) return false;
  return true;
}

export function validateReplyParent(
  parent: { postId: string; parentId: string | null; hidden: boolean } | null,
  postId: string,
): { ok: true } | { ok: false; error: string } {
  if (!parent || parent.postId !== postId) return { ok: false, error: "parent not found" };
  if (parent.parentId) return { ok: false, error: "replies are one level deep" };
  if (parent.hidden) return { ok: false, error: "parent hidden" };
  return { ok: true };
}

export function sortTopicPosts<T extends { pinned: boolean; createdAt: number; likeCount?: number }>(posts: T[]): T[] {
  return [...posts].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    if (a.createdAt !== b.createdAt) return b.createdAt - a.createdAt;
    return 0;
  });
}

export function activityFromIds(input: {
  postAuthorIds: string[];
  commentAuthorIds: string[];
  submissionArtistIds: string[];
}) {
  const posting = new Set(input.postAuthorIds);
  const commenting = new Set(input.commentAuthorIds);
  const submitting = new Set(input.submissionArtistIds);
  const discussion = new Set([...posting, ...commenting]);
  const active = new Set([...discussion, ...submitting]);
  return {
    postingArtists: posting.size,
    commentingArtists: commenting.size,
    discussionArtists: discussion.size,
    submittingArtists: submitting.size,
    activeArtists: active.size,
    postCount: input.postAuthorIds.length,
    commentCount: input.commentAuthorIds.length,
    submissionCount: input.submissionArtistIds.length,
    postsPerDiscussionArtist: discussion.size ? input.postAuthorIds.length / discussion.size : null,
    commentsPerDiscussionArtist: discussion.size ? input.commentAuthorIds.length / discussion.size : null,
    submissionRate: discussion.size ? submitting.size / discussion.size : null,
  };
}

export function sevenDayReturnRate(events: { userId: string; at: number }[], now: number): number | null {
  const week = 7 * 24 * 60 * 60 * 1000;
  const prior = new Set<string>();
  const recent = new Set<string>();
  for (const event of events) {
    if (event.at < now - week) prior.add(event.userId);
    else if (event.at <= now) recent.add(event.userId);
  }
  if (prior.size === 0) return null;
  let returned = 0;
  for (const userId of prior) if (recent.has(userId)) returned += 1;
  return returned / prior.size;
}

export function nextTopicRejoinRate(activities: { topicId: string; userId: string }[]): number | null {
  const topics = new Set(activities.map((item) => item.topicId));
  if (topics.size < 2) return null;
  const byUser = new Map<string, Set<string>>();
  for (const item of activities) {
    const set = byUser.get(item.userId) ?? new Set<string>();
    set.add(item.topicId);
    byUser.set(item.userId, set);
  }
  if (byUser.size === 0) return null;
  let rejoined = 0;
  for (const set of byUser.values()) if (set.size >= 2) rejoined += 1;
  return rejoined / byUser.size;
}

export function completionRate(topics: { status: string; submissionCount: number }[]): number | null {
  const archived = topics.filter((topic) => topic.status === "ARCHIVED");
  if (archived.length === 0) return null;
  const completed = archived.filter((topic) => topic.submissionCount > 0).length;
  return completed / archived.length;
}

export function usersDueDeadlineReminder(input: {
  now: Date;
  deadline: Date | null;
  activeUserIds: string[];
  alreadyNotifiedUserIds: string[];
  leadMs?: number;
}): string[] {
  if (!input.deadline || input.now > input.deadline) return [];
  const lead = input.leadMs ?? 3 * 24 * 60 * 60 * 1000;
  if (input.deadline.getTime() - input.now.getTime() > lead) return [];
  const skip = new Set(input.alreadyNotifiedUserIds);
  return [...new Set(input.activeUserIds)].filter((userId) => userId && !skip.has(userId));
}

export function assertAdmin(viewer: CommunityViewer): { ok: true } | { ok: false; status: number; error: string } {
  if (!viewer.isAdmin) return { ok: false, status: 401, error: "unauthorized" };
  return { ok: true };
}

export function communityWriteLimit(userId: string, action: "post" | "comment" | "report") {
  const spec = action === "comment"
    ? { max: 30, windowMs: 10 * 60 * 1000 }
    : action === "report"
      ? { max: 10, windowMs: 60 * 60 * 1000 }
      : { max: 8, windowMs: 10 * 60 * 1000 };
  return consumeRateLimit({ key: `community:${action}:${userId}`, max: spec.max, windowMs: spec.windowMs });
}

export function resetCommunityWriteLimit(userId: string, action: "post" | "comment" | "report") {
  clearRateLimit(`community:${action}:${userId}`);
}

export function artistPostKind(value: unknown): PostKind | null {
  const kind = String(value ?? "DISCUSSION");
  if (kind === "ANNOUNCEMENT") return null;
  return isPostKind(kind) ? kind : null;
}

/** A signed-in member keeps their own id and name. ROB is only an admin with no member session. */
export function communityAuthorRole(role: CommunityViewer["role"]): "artist" | "gallery" | "curator" {
  if (role === "gallery" || role === "curator") return role;
  return "artist";
}

export function communityAuthorIdentity(
  viewer: CommunityViewer,
  profileName?: string | null,
): { authorId: string; authorName: string } | null {
  if (viewer.userId) {
    const name = profileName?.trim();
    const fallback = viewer.role === "curator" ? "Curator" : viewer.role === "gallery" ? "Gallery" : "Artist";
    return { authorId: viewer.userId, authorName: name || fallback };
  }
  if (viewer.isAdmin) return { authorId: "admin", authorName: "ROB" };
  return null;
}

export function ownsCommunityRecord(authorId: string, viewer: CommunityViewer): boolean {
  return Boolean(viewer.userId) && viewer.userId === authorId;
}
