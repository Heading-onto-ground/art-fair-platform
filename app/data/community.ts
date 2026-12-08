import { prisma } from "@/lib/prisma";
import { visiblePostImages } from "@/lib/community/postImages";

export type PostCategory =
  | "general"
  | "critique"
  | "collaboration"
  | "tips"
  | "exhibition"
  | "inspiration"
  | "find_collab"
  | "art_chat"
  | "daily"
  | "meetup"
  | "find_exhibit";

export type Comment = {
  id: string;
  postId: string;
  parentId?: string | null;
  authorId: string;
  authorName: string;
  authorRole: "artist" | "gallery";
  content: string;
  createdAt: number;
};

export type PostResponse = {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  category: PostCategory;
  title: string;
  content: string;
  imageUrl?: string;
  imageUrls?: string[];
  topicId?: string | null;
  kind?: string;
  hidden?: boolean;
  pinned: boolean;
  likeCount: number;
  liked: boolean;
  commentCount: number;
  comments: Comment[];
  boardNumber?: number | null;
  viewCount: number;
  createdAt: number;
  updatedAt: number;
};

const SEED_AUTHOR_IDS = [
  "user_artist_yuna", "user_artist_leon", "user_artist_sofia",
  "user_artist_kenji", "user_artist_mika", "user_artist_anna",
  "user_artist_jimin", "user_artist_hana",
];

async function ensureSeeded() {
  try {
    await prisma.communityPost.deleteMany({ where: { authorId: { in: SEED_AUTHOR_IDS } } });
  } catch (e) {
    console.error("Community seed cleanup error (non-fatal):", e);
  }
}

let _seedPromise: Promise<void> | null = null;
function seed() {
  if (!_seedPromise) _seedPromise = ensureSeeded();
  return _seedPromise;
}

export async function listPosts(category?: PostCategory): Promise<SerializablePost[]> {
  await seed();
  const where = category
    ? { category, topicId: null, hidden: false }
    : { topicId: null, hidden: false };
  return prisma.communityPost.findMany({
    where,
    orderBy: [{ pinned: "desc" }, { createdAt: "desc" }],
    include: { comments: { where: { hidden: false }, orderBy: { createdAt: "asc" } }, likes: true, _count: { select: { comments: true, likes: true } } },
  }) as Promise<SerializablePost[]>;
}

export async function getPost(id: string) {
  return prisma.communityPost.findUnique({
    where: { id },
    include: { comments: { where: { hidden: false }, orderBy: { createdAt: "asc" } }, likes: true, _count: { select: { comments: true, likes: true } } },
  });
}

export async function createPost(input: {
  authorId: string;
  authorName: string;
  authorRole: "artist" | "gallery";
  category: PostCategory;
  title: string;
  content: string;
  imageUrl?: string;
  imageUrls?: string[];
}) {
  const post = await prisma.communityPost.create({
    data: {
      authorId: input.authorId,
      authorName: input.authorName,
      authorRole: input.authorRole,
      category: input.category,
      title: input.title,
      content: input.content,
      imageUrl: input.imageUrls?.[0] ?? input.imageUrl,
      imageUrls: input.imageUrls ?? (input.imageUrl ? [input.imageUrl] : []),
    },
    include: { comments: true, likes: true, _count: { select: { comments: true, likes: true } } },
  });
  try {
    const [artists, galleries] = await Promise.all([
      prisma.artistProfile.findMany({ where: { notify_new_community_post: true }, select: { userId: true } }),
      prisma.galleryProfile.findMany({ where: { notify_new_community_post: true }, select: { userId: true } }),
    ]);
    const userIds = [...new Set([...artists, ...galleries].map((p) => p.userId))];
    const targetUserIds = userIds.filter((userId) => userId !== input.authorId);
    if (targetUserIds.length) {
      await prisma.notification.createMany({
        data: targetUserIds.map((userId) => ({
          userId,
          type: "community_new_post",
          title: "New community post",
          message: post.title,
          link: `/community/${post.id}`,
          data: { postId: post.id, title: post.title },
        })),
      });
    }
  } catch (ne) {
    console.error("community_new_post notification error:", ne);
  }
  return post;
}

export async function addComment(input: {
  postId: string;
  parentId?: string | null;
  authorId: string;
  authorName: string;
  authorRole: "artist" | "gallery";
  content: string;
}) {
  const comment = await prisma.communityComment.create({
    data: {
      postId: input.postId,
      parentId: input.parentId ?? null,
      authorId: input.authorId,
      authorName: input.authorName,
      authorRole: input.authorRole,
      content: input.content,
    },
  });
  // Update post updatedAt
  await prisma.communityPost.update({ where: { id: input.postId }, data: { updatedAt: new Date() } });
  return comment;
}

export async function toggleLike(postId: string, userId: string): Promise<boolean> {
  const existing = await prisma.communityLike.findUnique({
    where: { postId_userId: { postId, userId } },
  });
  if (existing) {
    await prisma.communityLike.delete({ where: { id: existing.id } });
    return false; // unliked
  } else {
    await prisma.communityLike.create({ data: { postId, userId } });
    return true; // liked
  }
}

type SerializableComment = {
  id: string;
  postId: string;
  parentId?: string | null;
  authorId: string;
  authorName: string;
  authorRole: "artist" | "gallery" | string;
  content: string;
  createdAt: Date | number | string;
};

type SerializablePost = {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  category: string;
  title: string;
  content: string;
  imageUrl?: string | null;
  imageUrls?: string[] | null;
  topicId?: string | null;
  kind?: string | null;
  hidden?: boolean | null;
  pinned: boolean;
  boardNumber?: number | null;
  viewCount?: number | null;
  createdAt: Date | number | string;
  updatedAt: Date | number | string;
  likes?: { userId: string }[];
  comments?: SerializableComment[];
  _count?: { likes?: number; comments?: number };
};

export function serializePost(post: SerializablePost, currentUserId?: string): PostResponse {
  const likeCount = post._count?.likes ?? post.likes?.length ?? 0;
  const liked = currentUserId ? (post.likes ?? []).some((like) => like.userId === currentUserId) : false;
  const comments: Comment[] = (post.comments ?? []).map((comment) => ({
    id: comment.id,
    postId: comment.postId,
    parentId: comment.parentId ?? null,
    authorId: comment.authorId,
    authorName: comment.authorName,
    authorRole: comment.authorRole === "gallery" ? "gallery" : "artist",
    content: comment.content,
    createdAt: comment.createdAt instanceof Date ? comment.createdAt.getTime() : Number(comment.createdAt),
  }));

  return {
    id: post.id,
    authorId: post.authorId,
    authorName: post.authorName,
    authorRole: post.authorRole,
    category: post.category as PostCategory,
    title: post.title,
    content: post.content,
    imageUrl: visiblePostImages(post.imageUrls, post.imageUrl)[0],
    imageUrls: visiblePostImages(post.imageUrls, post.imageUrl),
    topicId: post.topicId ?? null,
    kind: post.kind ?? "DISCUSSION",
    hidden: Boolean(post.hidden),
    pinned: post.pinned,
    likeCount,
    liked,
    commentCount: post._count?.comments ?? comments.length,
    comments,
    boardNumber: post.boardNumber ?? null,
    viewCount: post.viewCount ?? 0,
    createdAt: post.createdAt instanceof Date ? post.createdAt.getTime() : Number(post.createdAt),
    updatedAt: post.updatedAt instanceof Date ? post.updatedAt.getTime() : Number(post.updatedAt),
  };
}
