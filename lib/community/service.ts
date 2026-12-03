import type { CommunityTopic } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createNotification } from "@/app/data/notifications";
import { releasedImageUrl, storeArtworkImage } from "@/lib/artworkStorage";
import { FREE_PLAN_LIMITS } from "@/lib/freePlan";
import { consumeRateLimit } from "@/lib/rateLimit";
import {
  activityFromIds,
  artistPostKind,
  canReadPost,
  canReadSubmission,
  canReadTopic,
  communityWriteLimit,
  completionRate,
  discussBlock,
  communityAuthorIdentity,
  communityAuthorRole,
  duplicateArtworkSubmission,
  nextTopicRejoinRate,
  ownsCommunityRecord,
  parseArtworkYear,
  REPORT_REASONS,
  resolveNewArtworkFlags,
  sanitizeCommunityText,
  sevenDayReturnRate,
  submissionBlock,
  usersDueDeadlineReminder,
  validateCommunityImage,
  validateReplyParent,
  validateTopicWrite,
  type CommunityViewer,
  type TopicAccess,
  type TopicWrite,
} from "@/lib/community/policy";

function listed<T>(value: unknown): T[] {
  return Array.isArray(value) ? value as T[] : [];
}

type FeedPost = {
  id: string;
  title: string;
  authorName: string;
  kind: string;
  createdAt: Date;
  topic: { slug: string; title: string } | null;
  _count: { comments: number };
};

type SubmissionRow = {
  id: string;
  topicId: string;
  artworkId: string;
  artistUserId: string;
  interpretation: string;
  year: number | null;
  dimensions: string | null;
  publicConsent: boolean;
  status: string;
  submittedAt: Date;
  topic?: {
    slug: string;
    title: string;
    status: string;
    visibility: string;
    submissionOpensAt: Date | null;
    submissionDeadline: Date | null;
  };
  artwork: {
    id: string;
    title: string | null;
    imageUrl: string;
    medium: string | null;
    caption: string | null;
    artist: { name: string; artistId: string; userId: string };
  };
};

type DetailPost = {
  id: string;
  title: string;
  content: string;
  imageUrl: string | null;
  kind: string;
  pinned: boolean;
  hidden: boolean;
  authorId: string;
  authorName: string;
  createdAt: Date;
  _count: { comments: number };
};

export class CommunityError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

function topicAccess(topic: {
  status: string;
  visibility: string;
  submissionOpensAt?: Date | null;
  submissionDeadline?: Date | null;
}): TopicAccess {
  return {
    status: topic.status as TopicAccess["status"],
    visibility: topic.visibility as TopicAccess["visibility"],
    submissionOpensAt: topic.submissionOpensAt,
    submissionDeadline: topic.submissionDeadline,
  };
}

async function uniqueSlug(base: string): Promise<string> {
  let slug = base || "topic";
  let n = 2;
  while (await prisma.communityTopic.findUnique({ where: { slug }, select: { id: true } })) {
    slug = `${base}-${n}`;
    n += 1;
    if (n > 50) slug = `${base}-${Date.now().toString(36)}`;
  }
  return slug;
}

function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

async function activityForTopics(topicIds: string[]) {
  if (topicIds.length === 0) return new Map<string, ReturnType<typeof activityFromIds>>();
  const [posts, comments, submissions] = await Promise.all([
    prisma.communityPost.findMany({
      where: { topicId: { in: topicIds }, hidden: false },
      select: { topicId: true, authorId: true },
    }),
    prisma.communityComment.findMany({
      where: { hidden: false, post: { topicId: { in: topicIds }, hidden: false } },
      select: { authorId: true, post: { select: { topicId: true } } },
    }),
    prisma.communityArtworkSubmission.findMany({
      where: { topicId: { in: topicIds }, status: "SUBMITTED" },
      select: { topicId: true, artistUserId: true },
    }),
  ]);
  const grouped = new Map<string, { postAuthorIds: string[]; commentAuthorIds: string[]; submissionArtistIds: string[] }>();
  for (const id of topicIds) grouped.set(id, { postAuthorIds: [], commentAuthorIds: [], submissionArtistIds: [] });
  for (const post of posts) {
    if (post.topicId) grouped.get(post.topicId)?.postAuthorIds.push(post.authorId);
  }
  for (const comment of comments) {
    const topicId = comment.post.topicId;
    if (topicId) grouped.get(topicId)?.commentAuthorIds.push(comment.authorId);
  }
  for (const submission of submissions) grouped.get(submission.topicId)?.submissionArtistIds.push(submission.artistUserId);
  return new Map([...grouped.entries()].map(([id, counts]) => [id, activityFromIds(counts)]));
}

function card(topic: {
  id: string;
  slug: string;
  title: string;
  description: string;
  question: string;
  coverImage: string | null;
  startsAt: Date;
  discussionEndsAt: Date | null;
  submissionOpensAt: Date | null;
  submissionDeadline: Date | null;
  participationNote: string | null;
  allowedMedia: string | null;
  visibility: string;
  status: string;
}, counts: ReturnType<typeof activityFromIds> | undefined) {
  return {
    id: topic.id,
    slug: topic.slug,
    title: topic.title,
    description: topic.description,
    question: topic.question,
    coverImage: topic.coverImage,
    startsAt: topic.startsAt.toISOString(),
    discussionEndsAt: iso(topic.discussionEndsAt),
    submissionOpensAt: iso(topic.submissionOpensAt),
    submissionDeadline: iso(topic.submissionDeadline),
    participationNote: topic.participationNote,
    allowedMedia: topic.allowedMedia,
    visibility: topic.visibility,
    status: topic.status,
    ...(counts ?? activityFromIds({ postAuthorIds: [], commentAuthorIds: [], submissionArtistIds: [] })),
  };
}

async function visibleTopics(viewer: CommunityViewer, scope: "active" | "archive" | "all") {
  const where = scope === "archive"
    ? { status: "ARCHIVED" }
    : scope === "active"
      ? { status: { in: ["OPEN", "DISCUSSION", "CREATION", "SUBMISSION"] } }
      : {};
  const rows = listed<CommunityTopic>(await prisma.communityTopic.findMany({ where, orderBy: { startsAt: "desc" } }));
  return rows.filter((topic) => canReadTopic(topicAccess(topic), viewer));
}

export async function listTopics(viewer: CommunityViewer, scope: "active" | "archive") {
  const topics = await visibleTopics(viewer, scope);
  const counts = await activityForTopics(topics.map((topic) => topic.id));
  return topics.map((topic) => card(topic, counts.get(topic.id)));
}

export async function listCommunityHome(viewer: CommunityViewer) {
  const listedTopics = await listTopics(viewer, "active");
  let topics = listedTopics;
  try {
    const { topicBoardAllows } = await import("@/lib/community/boardStore");
    const allowed = [];
    for (const topic of listedTopics) {
      if (await topicBoardAllows(topic.id, viewer)) allowed.push(topic);
    }
    topics = allowed;
  } catch {
    topics = listedTopics;
  }
  const topicIds = topics.map((topic) => topic.id);
  const [postRows, submissionRows] = await Promise.all([
    topicIds.length
      ? prisma.communityPost.findMany({
          where: { topicId: { in: topicIds }, hidden: false },
          orderBy: { createdAt: "desc" },
          take: 8,
          include: {
            topic: { select: { slug: true, title: true } },
            _count: { select: { comments: { where: { hidden: false } } } },
          },
        })
      : Promise.resolve([]),
    topicIds.length
      ? prisma.communityArtworkSubmission.findMany({
          where: { topicId: { in: topicIds }, status: "SUBMITTED" },
          orderBy: { submittedAt: "desc" },
          take: 24,
          include: {
            topic: { select: { slug: true, title: true, status: true, visibility: true, submissionOpensAt: true, submissionDeadline: true } },
            artwork: {
              select: {
                id: true,
                title: true,
                imageUrl: true,
                medium: true,
                caption: true,
                artist: { select: { name: true, artistId: true, userId: true } },
              },
            },
          },
        })
      : Promise.resolve([]),
  ]);
  const posts = listed<FeedPost>(postRows);
  const submissions = listed<SubmissionRow>(submissionRows);
  const works = submissions
    .filter((submission) => submission.topic != null && canReadSubmission(submission, topicAccess(submission.topic), viewer))
    .slice(0, 8)
    .map(serializeSubmission);
  return {
    topics,
    discussions: posts.map((post) => ({
      id: post.id,
      title: post.title,
      authorName: post.authorName,
      kind: post.kind,
      createdAt: post.createdAt.toISOString(),
      commentCount: post._count.comments,
      topicSlug: post.topic?.slug ?? null,
      topicTitle: post.topic?.title ?? null,
    })),
    works,
  };
}

function serializeSubmission(submission: {
  id: string;
  topicId: string;
  artworkId: string;
  artistUserId: string;
  interpretation: string;
  year: number | null;
  dimensions: string | null;
  publicConsent: boolean;
  status: string;
  submittedAt: Date;
  topic?: { slug: string; title: string };
  artwork: {
    id: string;
    title: string | null;
    imageUrl: string;
    medium: string | null;
    caption: string | null;
    artist: { name: string; artistId: string; userId: string };
  };
}) {
  return {
    id: submission.id,
    topicId: submission.topicId,
    topicSlug: submission.topic?.slug ?? null,
    topicTitle: submission.topic?.title ?? null,
    artworkId: submission.artworkId,
    artistUserId: submission.artistUserId,
    artistName: submission.artwork.artist.name,
    artistPublicId: submission.artwork.artist.artistId,
    title: submission.artwork.title,
    imageUrl: releasedImageUrl(submission.artwork.imageUrl, submission.publicConsent) ?? "",
    medium: submission.artwork.medium,
    caption: submission.artwork.caption,
    interpretation: submission.interpretation,
    year: submission.year,
    dimensions: submission.dimensions,
    publicConsent: submission.publicConsent,
    status: submission.status,
    submittedAt: submission.submittedAt.toISOString(),
  };
}

export async function getTopicDetail(slug: string, viewer: CommunityViewer) {
  const topic = await prisma.communityTopic.findUnique({ where: { slug } });
  if (!topic || !canReadTopic(topicAccess(topic), viewer)) return null;
  const { topicBoardAllows } = await import("@/lib/community/boardStore");
  if (!(await topicBoardAllows(topic.id, viewer))) return null;
  const [postRows, submissionRows, counts] = await Promise.all([
    prisma.communityPost.findMany({
      where: {
        topicId: topic.id,
        OR: [
          { hidden: false },
          ...(viewer.userId ? [{ hidden: true, authorId: viewer.userId }] : []),
          ...(viewer.isAdmin ? [{ hidden: true }] : []),
        ],
      },
      orderBy: [{ pinned: "desc" }, { createdAt: "desc" }],
      take: 80,
      include: { _count: { select: { comments: { where: { hidden: false } } } } },
    }),
    prisma.communityArtworkSubmission.findMany({
      where: { topicId: topic.id, status: { not: "WITHDRAWN" } },
      orderBy: { submittedAt: "desc" },
      include: {
        artwork: {
          select: {
            id: true,
            title: true,
            imageUrl: true,
            medium: true,
            caption: true,
            artist: { select: { name: true, artistId: true, userId: true } },
          },
        },
      },
    }),
    activityForTopics([topic.id]),
  ]);
  const posts = listed<DetailPost>(postRows);
  const submissions = listed<SubmissionRow>(submissionRows);
  const visiblePosts = [...posts].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.createdAt.getTime() - a.createdAt.getTime();
  }).filter((post) => canReadPost(post, topicAccess(topic), viewer));
  return {
    topic: card(topic, counts.get(topic.id)),
    posts: visiblePosts.map((post) => ({
      id: post.id,
      title: post.title,
      content: post.content,
      imageUrl: releasedImageUrl(post.imageUrl, false),
      kind: post.kind,
      pinned: post.pinned,
      hidden: post.hidden,
      authorId: post.authorId,
      authorName: post.authorName,
      createdAt: post.createdAt.toISOString(),
      commentCount: post._count.comments,
    })),
    submissions: submissions
      .filter((submission) => canReadSubmission(submission, topicAccess(topic), viewer))
      .map((submission) => serializeSubmission({ ...submission, topic: { slug: topic.slug, title: topic.title } })),
  };
}

export async function recordTopicView(slug: string, viewer: CommunityViewer) {
  if (!viewer.userId || viewer.role !== "artist") return;
  const topic = await prisma.communityTopic.findUnique({ where: { slug } });
  if (!topic || !canReadTopic(topicAccess(topic), viewer)) return;
  const since = new Date(Date.now() - 12 * 60 * 60 * 1000);
  const existing = await prisma.communityTopicView.findFirst({
    where: { topicId: topic.id, userId: viewer.userId, viewedAt: { gte: since } },
    select: { id: true },
  });
  if (!existing) {
    await prisma.communityTopicView.create({ data: { topicId: topic.id, userId: viewer.userId } });
  }
}

async function authorName(userId: string, role: CommunityViewer["role"]) {
  if (role === "curator") {
    const profile = await prisma.curatorProfile.findUnique({ where: { userId }, select: { name: true } });
    return profile?.name || null;
  }
  if (role === "gallery") {
    const profile = await prisma.galleryProfile.findUnique({ where: { userId }, select: { name: true } });
    return profile?.name || null;
  }
  const profile = await prisma.artistProfile.findUnique({ where: { userId }, select: { name: true } });
  return profile?.name || null;
}

export async function createTopicPost(slug: string, viewer: CommunityViewer, body: Record<string, unknown>) {
  const topic = await prisma.communityTopic.findUnique({ where: { slug } });
  if (!topic) throw new CommunityError(404, "topic not found");
  const block = discussBlock(topicAccess(topic), viewer);
  if (block) throw new CommunityError(block === "unauthorized" ? 401 : 403, block);
  const identity = communityAuthorIdentity(
    viewer,
    viewer.userId ? await authorName(viewer.userId, viewer.role) : null,
  );
  if (!identity) throw new CommunityError(401, "unauthorized");
  const actorId = identity.authorId;
  const adminOnly = Boolean(viewer.isAdmin && !viewer.userId);
  const kind = adminOnly && body.kind === "ANNOUNCEMENT"
    ? "ANNOUNCEMENT"
    : artistPostKind(body.kind);
  if (!kind) throw new CommunityError(400, "invalid post type");
  if (!adminOnly && viewer.role !== "artist" && viewer.role !== "curator") throw new CommunityError(403, "artists only");
  const limit = communityWriteLimit(actorId, "post");
  if (!limit.allowed) throw new CommunityError(429, "too many requests");
  const title = sanitizeCommunityText(body.title, 160);
  const content = sanitizeCommunityText(body.content, 8000);
  if (!title || !content) throw new CommunityError(400, "title and content are required");
  let imageUrl: string | null = null;
  if (typeof body.imageUrl === "string" && body.imageUrl.trim()) {
    const image = validateCommunityImage(body.imageUrl);
    if (!image.ok) throw new CommunityError(400, image.error);
    const stored = await storeArtworkImage(actorId, image.value, { disclosure: "private" });
    if (!stored.ok) throw new CommunityError(400, stored.error);
    imageUrl = stored.url;
  }
  const pinned = adminOnly && kind === "ANNOUNCEMENT" && body.pinned === true;
  const post = await prisma.communityPost.create({
    data: {
      topicId: topic.id,
      authorId: actorId,
      authorName: identity.authorName,
      authorRole: communityAuthorRole(viewer.role),
      category: "general",
      kind,
      title,
      content,
      imageUrl,
      pinned,
    },
  });
  if (pinned) await notifyTopicAnnouncement(topic.id, topic.slug, title, post.id, actorId);
  return post;
}

async function notifyTopicAnnouncement(topicId: string, slug: string, title: string, postId: string, actorId: string) {
  const [postRows, commentRows] = await Promise.all([
    prisma.communityPost.findMany({ where: { topicId, hidden: false }, select: { authorId: true } }),
    prisma.communityComment.findMany({
      where: { hidden: false, post: { topicId } },
      select: { authorId: true },
    }),
  ]);
  const posts = listed<{ authorId: string }>(postRows);
  const comments = listed<{ authorId: string }>(commentRows);
  const userIds = [...new Set([...posts.map((post) => post.authorId), ...comments.map((comment) => comment.authorId)])]
    .filter((userId) => userId && userId !== actorId && userId !== "admin");
  await Promise.all(userIds.map((userId) => createNotification({
    userId,
    type: "community_announcement",
    title: "주제 공지",
    message: title,
    link: `/community/posts/${postId}`,
    data: { topicId, postId, slug },
  }).catch(() => null)));
}

export async function updateOwnPost(postId: string, viewer: CommunityViewer, body: Record<string, unknown>) {
  if (!viewer.userId) throw new CommunityError(401, "unauthorized");
  const post = await prisma.communityPost.findUnique({ where: { id: postId }, include: { topic: true } });
  if (!post || !canReadPost(post, post.topic ? topicAccess(post.topic) : null, viewer)) {
    throw new CommunityError(404, "not found");
  }
  const { boardAllows, topicBoardAllows } = await import("@/lib/community/boardStore");
  if (!(await boardAllows(post.boardId, viewer))) throw new CommunityError(404, "not found");
  if (post.topicId && !(await topicBoardAllows(post.topicId, viewer))) throw new CommunityError(404, "not found");
  if (!ownsCommunityRecord(post.authorId, viewer)) throw new CommunityError(403, "forbidden");
  if (post.topic && post.topic.status === "ARCHIVED") throw new CommunityError(403, "archived");
  const title = body.title == null ? post.title : sanitizeCommunityText(body.title, 160);
  const content = body.content == null ? post.content : sanitizeCommunityText(body.content, 8000);
  if (!title || !content) throw new CommunityError(400, "title and content are required");
  let imageUrl = post.imageUrl;
  if (body.imageUrl === null || body.imageUrl === "") imageUrl = null;
  else if (typeof body.imageUrl === "string" && body.imageUrl.trim() && body.imageUrl !== post.imageUrl) {
    const image = validateCommunityImage(body.imageUrl);
    if (!image.ok) throw new CommunityError(400, image.error);
    const stored = await storeArtworkImage(viewer.userId, image.value, { disclosure: "private" });
    if (!stored.ok) throw new CommunityError(400, stored.error);
    imageUrl = stored.url;
  }
  return prisma.communityPost.update({ where: { id: postId }, data: { title, content, imageUrl } });
}

export async function deleteOwnPost(postId: string, viewer: CommunityViewer) {
  if (!viewer.userId) throw new CommunityError(401, "unauthorized");
  const post = await prisma.communityPost.findUnique({ where: { id: postId }, include: { topic: true } });
  if (!post) throw new CommunityError(404, "not found");
  const { boardAllows, topicBoardAllows } = await import("@/lib/community/boardStore");
  if (!(await boardAllows(post.boardId, viewer))) throw new CommunityError(404, "not found");
  if (post.topicId && !(await topicBoardAllows(post.topicId, viewer))) throw new CommunityError(404, "not found");
  if (post.authorId !== viewer.userId) throw new CommunityError(403, "forbidden");
  if (post.topic && post.topic.status === "ARCHIVED") throw new CommunityError(403, "archived");
  await prisma.communityPost.delete({ where: { id: postId } });
}

export async function commentOnPost(postId: string, viewer: CommunityViewer, body: Record<string, unknown>) {
  const post = await prisma.communityPost.findUnique({ where: { id: postId }, include: { topic: true } });
  if (!post || !canReadPost(post, post.topic ? topicAccess(post.topic) : null, viewer)) {
    throw new CommunityError(404, "not found");
  }
  const { boardAllows, topicBoardAllows } = await import("@/lib/community/boardStore");
  if (!(await boardAllows(post.boardId, viewer))) throw new CommunityError(404, "not found");
  if (post.topicId && !(await topicBoardAllows(post.topicId, viewer))) throw new CommunityError(404, "not found");
  if (post.topic) {
    const block = discussBlock(topicAccess(post.topic), viewer);
    if (block) throw new CommunityError(block === "unauthorized" ? 401 : 403, block);
  } else if (!viewer.userId) {
    throw new CommunityError(401, "unauthorized");
  }
  const profile = viewer.userId
    ? await prisma.artistProfile.findUnique({ where: { userId: viewer.userId }, select: { name: true } })
    : null;
  const gallery = viewer.role === "gallery" && viewer.userId
    ? await prisma.galleryProfile.findUnique({ where: { userId: viewer.userId }, select: { name: true } })
    : null;
  const curator = viewer.role === "curator" && viewer.userId
    ? await prisma.curatorProfile.findUnique({ where: { userId: viewer.userId }, select: { name: true } })
    : null;
  const identity = communityAuthorIdentity(viewer, profile?.name || gallery?.name || curator?.name);
  if (!identity) throw new CommunityError(401, "unauthorized");
  const actorId = identity.authorId;
  const limit = communityWriteLimit(actorId, "comment");
  if (!limit.allowed) throw new CommunityError(429, "too many requests");
  const content = sanitizeCommunityText(body.content, 4000);
  if (!content) throw new CommunityError(400, "content is required");
  const parentId = typeof body.parentCommentId === "string" ? body.parentCommentId : null;
  if (parentId) {
    const parent = await prisma.communityComment.findUnique({ where: { id: parentId } });
    const check = validateReplyParent(parent, postId);
    if (!check.ok) throw new CommunityError(400, check.error);
  }
  const comment = await prisma.communityComment.create({
    data: {
      postId,
      parentId,
      authorId: actorId,
      authorName: identity.authorName,
      authorRole: communityAuthorRole(viewer.role),
      content,
    },
  });
  await prisma.communityPost.update({ where: { id: postId }, data: { updatedAt: new Date() } });
  const targets = new Set<string>();
  if (post.authorId !== actorId) targets.add(post.authorId);
  if (parentId) {
    const parent = await prisma.communityComment.findUnique({ where: { id: parentId }, select: { authorId: true } });
    if (parent && parent.authorId !== actorId) targets.add(parent.authorId);
  }
  await Promise.all([...targets].map((userId) => createNotification({
    userId,
    type: parentId && userId !== post.authorId ? "community_reply" : parentId ? "community_reply" : "community_comment",
    title: parentId ? "내 댓글에 답글이 달렸습니다" : "내 글에 댓글이 달렸습니다",
    message: content.slice(0, 140),
    link: `/community/posts/${postId}`,
    data: { postId, commentId: comment.id, parentCommentId: parentId },
  }).catch(() => null)));
  return comment;
}

export async function updateOwnComment(postId: string, commentId: string, viewer: CommunityViewer, contentRaw: unknown) {
  if (!viewer.userId) throw new CommunityError(401, "unauthorized");
  const comment = await prisma.communityComment.findUnique({ where: { id: commentId }, include: { post: { include: { topic: true } } } });
  if (!comment || comment.postId !== postId) throw new CommunityError(404, "not found");
  if (comment.authorId !== viewer.userId) throw new CommunityError(403, "forbidden");
  if (comment.post.topic?.status === "ARCHIVED") throw new CommunityError(403, "archived");
  const content = sanitizeCommunityText(contentRaw, 4000);
  if (!content) throw new CommunityError(400, "content is required");
  return prisma.communityComment.update({ where: { id: commentId }, data: { content } });
}

export async function deleteOwnComment(postId: string, commentId: string, viewer: CommunityViewer) {
  if (!viewer.userId) throw new CommunityError(401, "unauthorized");
  const comment = await prisma.communityComment.findUnique({ where: { id: commentId }, include: { post: { include: { topic: true } } } });
  if (!comment || comment.postId !== postId) throw new CommunityError(404, "not found");
  if (!ownsCommunityRecord(comment.authorId, viewer)) throw new CommunityError(403, "forbidden");
  if (comment.post.topic?.status === "ARCHIVED") throw new CommunityError(403, "archived");
  await prisma.communityComment.delete({ where: { id: commentId } });
}

export async function submitTopicArtwork(slug: string, viewer: CommunityViewer, body: Record<string, unknown>) {
  if (!viewer.userId || viewer.role !== "artist") {
    throw new CommunityError(viewer.userId ? 403 : 401, viewer.userId ? "artists only" : "unauthorized");
  }
  const topic = await prisma.communityTopic.findUnique({ where: { slug } });
  if (!topic) throw new CommunityError(404, "topic not found");
  const block = submissionBlock(topicAccess(topic), viewer, new Date());
  if (block) throw new CommunityError(block === "unauthorized" ? 401 : 403, block);
  const profile = await prisma.artistProfile.findUnique({ where: { userId: viewer.userId }, select: { id: true, genre: true } });
  if (!profile) throw new CommunityError(404, "artist profile required");
  const interpretation = sanitizeCommunityText(body.interpretation, 4000);
  if (!interpretation) throw new CommunityError(400, "interpretation is required");
  const year = parseArtworkYear(body.year);
  if (body.year && year == null) throw new CommunityError(400, "invalid year");
  const dimensions = sanitizeCommunityText(body.dimensions, 80) || null;
  const flags = resolveNewArtworkFlags(body);
  let artworkId = typeof body.artworkId === "string" ? body.artworkId : "";
  if (artworkId) {
    const artwork = await prisma.artwork.findUnique({ where: { id: artworkId }, include: { artist: { select: { userId: true } } } });
    if (!artwork || artwork.artist.userId !== viewer.userId) throw new CommunityError(403, "forbidden");
  } else if (body.artwork && typeof body.artwork === "object") {
    const artwork = body.artwork as Record<string, unknown>;
    const image = validateCommunityImage(artwork.imageUrl);
    if (!image.ok) throw new CommunityError(400, image.error);
    const uploadRate = consumeRateLimit({
      key: `free-plan:artwork-upload:${viewer.userId}`,
      max: FREE_PLAN_LIMITS.maxArtworkUploadsPerDay,
      windowMs: 24 * 60 * 60 * 1000,
    });
    if (!uploadRate.allowed) throw new CommunityError(429, "artwork upload limit");
    const count = await prisma.artwork.count({ where: { artistId: profile.id } });
    if (count >= FREE_PLAN_LIMITS.maxArtworksPerArtist) throw new CommunityError(403, "artwork limit");
    const stored = await storeArtworkImage(viewer.userId, image.value, {
      disclosure: flags.publicConsent ? "public" : "private",
    });
    if (!stored.ok) throw new CommunityError(400, stored.error);
    const created = await prisma.artwork.create({
      data: {
        artistId: profile.id,
        title: sanitizeCommunityText(artwork.title, 160) || "Untitled",
        caption: sanitizeCommunityText(artwork.caption, 4000) || null,
        imageUrl: stored.url,
        medium: sanitizeCommunityText(artwork.medium, 120) || profile.genre || null,
        isPublic: flags.isPublic,
        inPortfolio: flags.inPortfolio,
        postType: "work",
      },
    });
    artworkId = created.id;
  } else {
    throw new CommunityError(400, "artwork required");
  }
  const existing = await prisma.communityArtworkSubmission.findMany({
    where: { topicId: topic.id },
    select: { artworkId: true },
  });
  if (duplicateArtworkSubmission(listed<{ artworkId: string }>(existing).map((row) => row.artworkId), artworkId)) {
    throw new CommunityError(409, "duplicate submission");
  }
  try {
    return await prisma.communityArtworkSubmission.create({
      data: {
        topicId: topic.id,
        artworkId,
        artistUserId: viewer.userId,
        interpretation,
        year,
        dimensions,
        publicConsent: flags.publicConsent,
        status: "SUBMITTED",
      },
    });
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && (error as { code?: string }).code === "P2002") {
      throw new CommunityError(409, "duplicate submission");
    }
    throw error;
  }
}

export async function withdrawSubmission(slug: string, submissionId: string, viewer: CommunityViewer) {
  if (!viewer.userId) throw new CommunityError(401, "unauthorized");
  const submission = await prisma.communityArtworkSubmission.findUnique({ where: { id: submissionId }, include: { topic: true } });
  if (!submission || submission.topic.slug !== slug) throw new CommunityError(404, "not found");
  if (submission.artistUserId !== viewer.userId) throw new CommunityError(403, "forbidden");
  if (submission.topic.status === "ARCHIVED") throw new CommunityError(403, "archived");
  await prisma.communityArtworkSubmission.delete({ where: { id: submissionId } });
}

export async function createReport(viewer: CommunityViewer, body: Record<string, unknown>) {
  if (!viewer.userId) throw new CommunityError(401, "unauthorized");
  const limit = communityWriteLimit(viewer.userId, "report");
  if (!limit.allowed) throw new CommunityError(429, "too many requests");
  const targetType = String(body.targetType || "");
  const targetId = String(body.targetId || "");
  const reason = String(body.reason || "");
  if (!["post", "comment", "submission"].includes(targetType) || !targetId) {
    throw new CommunityError(400, "invalid report");
  }
  if (!(REPORT_REASONS as readonly string[]).includes(reason)) throw new CommunityError(400, "invalid reason");
  const open = await prisma.communityReport.findFirst({
    where: { reporterId: viewer.userId, targetType, targetId, status: "OPEN" },
    select: { id: true },
  });
  if (open) throw new CommunityError(409, "already reported");
  return prisma.communityReport.create({
    data: {
      reporterId: viewer.userId,
      targetType,
      targetId,
      reason,
      detail: sanitizeCommunityText(body.detail, 1000) || null,
    },
  });
}

export async function createTopic(viewer: CommunityViewer, body: Record<string, unknown>, adminEmail?: string) {
  if (!viewer.isAdmin) throw new CommunityError(401, "unauthorized");
  const parsed = validateTopicWrite(body);
  if (!parsed.ok) throw new CommunityError(400, parsed.error);
  const slug = await uniqueSlug(parsed.value.slug === "topic" ? `topic-${Date.now().toString(36)}` : parsed.value.slug);
  return prisma.communityTopic.create({ data: { ...parsed.value, slug, createdByEmail: adminEmail ?? null } });
}

export async function updateTopic(id: string, viewer: CommunityViewer, body: Record<string, unknown>) {
  if (!viewer.isAdmin) throw new CommunityError(401, "unauthorized");
  const current = await prisma.communityTopic.findUnique({ where: { id } });
  if (!current) throw new CommunityError(404, "not found");
  const parsed = validateTopicWrite({
    title: body.title ?? current.title,
    description: body.description ?? current.description,
    question: body.question ?? current.question,
    slug: body.slug ?? current.slug,
    coverImage: body.coverImage === undefined ? current.coverImage : body.coverImage,
    startsAt: body.startsAt ?? current.startsAt.toISOString(),
    discussionEndsAt: body.discussionEndsAt === undefined ? current.discussionEndsAt?.toISOString() ?? "" : body.discussionEndsAt,
    submissionOpensAt: body.submissionOpensAt === undefined ? current.submissionOpensAt?.toISOString() ?? "" : body.submissionOpensAt,
    submissionDeadline: body.submissionDeadline === undefined ? current.submissionDeadline?.toISOString() ?? "" : body.submissionDeadline,
    participationNote: body.participationNote === undefined ? current.participationNote : body.participationNote,
    allowedMedia: body.allowedMedia === undefined ? current.allowedMedia : body.allowedMedia,
    visibility: body.visibility ?? current.visibility,
    status: body.status ?? current.status,
  });
  if (!parsed.ok) throw new CommunityError(400, parsed.error);
  let slug = parsed.value.slug;
  if (slug !== current.slug) slug = await uniqueSlug(slug);
  return prisma.communityTopic.update({ where: { id }, data: { ...parsed.value, slug } });
}

export async function listTopicsForAdmin() {
  const topics = listed<CommunityTopic>(await prisma.communityTopic.findMany({ orderBy: { updatedAt: "desc" } }));
  const counts = await activityForTopics(topics.map((topic) => topic.id));
  return topics.map((topic) => card(topic, counts.get(topic.id)));
}

export async function moderateCommunity(viewer: CommunityViewer, body: Record<string, unknown>) {
  if (!viewer.isAdmin) throw new CommunityError(401, "unauthorized");
  const action = String(body.action || "");
  if (action === "hide-post" || action === "unhide-post") {
    await prisma.communityPost.update({ where: { id: String(body.postId || "") }, data: { hidden: action === "hide-post" } });
    return { ok: true };
  }
  if (action === "pin-post") {
    const post = await prisma.communityPost.findUnique({ where: { id: String(body.postId || "") } });
    if (!post) throw new CommunityError(404, "not found");
    await prisma.communityPost.update({ where: { id: post.id }, data: { pinned: body.pinned === true, kind: body.pinned === true ? "ANNOUNCEMENT" : post.kind } });
    return { ok: true };
  }
  if (action === "hide-comment") {
    const id = String(body.commentId || "");
    await prisma.communityComment.updateMany({ where: { OR: [{ id }, { parentId: id }] }, data: { hidden: true } });
    return { ok: true };
  }
  if (action === "delete-comment") {
    await prisma.communityComment.delete({ where: { id: String(body.commentId || "") } });
    return { ok: true };
  }
  if (action === "submission-status") {
    const status = String(body.status || "");
    if (!["SUBMITTED", "HIDDEN"].includes(status)) throw new CommunityError(400, "invalid status");
    const submission = await prisma.communityArtworkSubmission.update({
      where: { id: String(body.submissionId || "") },
      data: { status },
      include: { topic: { select: { slug: true, title: true } } },
    });
    await createNotification({
      userId: submission.artistUserId,
      type: "community_submission_status",
      title: "작품 제출 상태가 바뀌었습니다",
      message: `${submission.topic.title}: ${status === "HIDDEN" ? "숨김" : "제출"}`,
      link: `/community/topics/${submission.topic.slug}`,
      data: { submissionId: submission.id, status },
    }).catch(() => null);
    return { ok: true };
  }
  throw new CommunityError(400, "invalid action");
}

export async function listReports() {
  return prisma.communityReport.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
}

export async function reviewReport(id: string, viewer: CommunityViewer, body: Record<string, unknown>) {
  if (!viewer.isAdmin) throw new CommunityError(401, "unauthorized");
  const status = String(body.status || "");
  if (!["REVIEWED", "DISMISSED", "ACTIONED"].includes(status)) throw new CommunityError(400, "invalid status");
  const report = await prisma.communityReport.update({
    where: { id },
    data: {
      status,
      adminNote: sanitizeCommunityText(body.adminNote, 1000) || null,
      reviewedAt: new Date(),
    },
  });
  if (status === "ACTIONED") {
    if (report.targetType === "post") await prisma.communityPost.updateMany({ where: { id: report.targetId }, data: { hidden: true } });
    if (report.targetType === "comment") {
      await prisma.communityComment.updateMany({ where: { OR: [{ id: report.targetId }, { parentId: report.targetId }] }, data: { hidden: true } });
    }
    if (report.targetType === "submission") {
      const submission = await prisma.communityArtworkSubmission.update({
        where: { id: report.targetId },
        data: { status: "HIDDEN" },
        include: { topic: { select: { slug: true, title: true } } },
      }).catch(() => null);
      if (submission) {
        await createNotification({
          userId: submission.artistUserId,
          type: "community_submission_status",
          title: "작품 제출 상태가 바뀌었습니다",
          message: `${submission.topic.title}: 숨김`,
          link: `/community/topics/${submission.topic.slug}`,
          data: { submissionId: submission.id, status: "HIDDEN" },
        }).catch(() => null);
      }
    }
  }
  return report;
}

export async function sendDeadlineReminders(now = new Date()) {
  const topics = await prisma.communityTopic.findMany({
    where: { status: { in: ["CREATION", "SUBMISSION"] }, submissionDeadline: { not: null } },
  });
  const recent = listed<{ userId: string; data: unknown }>(await prisma.notification.findMany({
    where: { type: "community_deadline", createdAt: { gte: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000) } },
    select: { userId: true, data: true },
  }));
  let created = 0;
  for (const topic of topics) {
    const [postRows, commentRows] = await Promise.all([
      prisma.communityPost.findMany({ where: { topicId: topic.id, hidden: false }, select: { authorId: true } }),
      prisma.communityComment.findMany({ where: { hidden: false, post: { topicId: topic.id } }, select: { authorId: true } }),
    ]);
    const posts = listed<{ authorId: string }>(postRows);
    const comments = listed<{ authorId: string }>(commentRows);
    const activeUserIds = [...posts.map((post) => post.authorId), ...comments.map((comment) => comment.authorId)];
    const already = recent
      .filter((row) => row.data && typeof row.data === "object" && (row.data as { topicId?: string }).topicId === topic.id)
      .map((row) => row.userId);
    const due = usersDueDeadlineReminder({
      now,
      deadline: topic.submissionDeadline,
      activeUserIds,
      alreadyNotifiedUserIds: already,
    });
    for (const userId of due) {
      await createNotification({
        userId,
        type: "community_deadline",
        title: "작품 제출 마감이 가까워졌습니다",
        message: topic.title,
        link: `/community/topics/${topic.slug}`,
        data: { topicId: topic.id },
      });
      created += 1;
    }
  }
  return { created };
}

export async function pilotMetrics(now = new Date()) {
  const [registeredArtists, topicRows, postRows, commentRows, submissionRows, viewRows] = await Promise.all([
    prisma.artistProfile.count(),
    prisma.communityTopic.findMany({ select: { id: true, status: true, startsAt: true } }),
    prisma.communityPost.findMany({ where: { topicId: { not: null }, hidden: false }, select: { topicId: true, authorId: true, createdAt: true } }),
    prisma.communityComment.findMany({ where: { hidden: false, post: { topicId: { not: null } } }, select: { authorId: true, createdAt: true, post: { select: { topicId: true } } } }),
    prisma.communityArtworkSubmission.findMany({ where: { status: "SUBMITTED" }, select: { topicId: true, artistUserId: true } }),
    prisma.communityTopicView.findMany({ select: { topicId: true, userId: true, viewedAt: true } }),
  ]);
  const topics = listed<{ id: string; status: string; startsAt: Date }>(topicRows);
  const posts = listed<{ topicId: string | null; authorId: string; createdAt: Date }>(postRows);
  const comments = listed<{ authorId: string; createdAt: Date; post: { topicId: string | null } }>(commentRows);
  const submissions = listed<{ topicId: string; artistUserId: string }>(submissionRows);
  const views = listed<{ topicId: string; userId: string; viewedAt: Date }>(viewRows);
  const topicIds = new Set(topics.map((topic) => topic.id));
  const postAuthors = posts.map((post) => post.authorId);
  const commentAuthors = comments.map((comment) => comment.authorId);
  const submissionArtists = submissions.map((submission) => submission.artistUserId);
  const activity = activityFromIds({
    postAuthorIds: postAuthors,
    commentAuthorIds: commentAuthors,
    submissionArtistIds: submissionArtists,
  });
  const viewers = new Set(views.map((view) => view.userId));
  const events = [
    ...posts.map((post) => ({ userId: post.authorId, at: post.createdAt.getTime() })),
    ...comments.map((comment) => ({ userId: comment.authorId, at: comment.createdAt.getTime() })),
    ...views.map((view) => ({ userId: view.userId, at: view.viewedAt.getTime() })),
  ];
  const activities = [
    ...posts.filter((post) => post.topicId).map((post) => ({ topicId: post.topicId as string, userId: post.authorId })),
    ...comments.filter((comment) => comment.post.topicId).map((comment) => ({ topicId: comment.post.topicId as string, userId: comment.authorId })),
    ...submissions.map((submission) => ({ topicId: submission.topicId, userId: submission.artistUserId })),
  ];
  const submissionCountByTopic = new Map<string, number>();
  for (const submission of submissions) {
    submissionCountByTopic.set(submission.topicId, (submissionCountByTopic.get(submission.topicId) ?? 0) + 1);
  }
  return {
    registeredArtists,
    topicViewers: viewers.size,
    topicCount: topicIds.size,
    ...activity,
    completionRate: completionRate(topics.map((topic) => ({
      status: topic.status,
      submissionCount: submissionCountByTopic.get(topic.id) ?? 0,
    }))),
    sevenDayReturnRate: sevenDayReturnRate(events, now.getTime()),
    nextTopicRejoinRate: nextTopicRejoinRate(activities),
  };
}

export type { TopicWrite };
