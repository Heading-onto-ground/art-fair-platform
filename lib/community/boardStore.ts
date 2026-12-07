import { prisma } from "@/lib/prisma";
import { releasedImageUrl } from "@/lib/artworkStorage";
import { slugifyTopic, canReadSubmission, communityAuthorIdentity, communityAuthorRole, communityWriteLimit, sanitizeCommunityText } from "@/lib/community/policy";
import { requestedCommunityImages, storeCommunityPostImages } from "@/lib/community/postImages";
import type { CommunityViewer } from "@/lib/community/policy";
import { CommunityError } from "@/lib/community/service";
import {
  boardReadable,
  boardWriteBlock,
  canDeleteBoard,
  parentMoveError,
  reorderSiblings,
  validateBoardInput,
  type BoardNode,
  type BoardStatus,
} from "@/lib/community/boards";

type Row = {
  id: string;
  parentId: string | null;
  topicId: string | null;
  name: string;
  description: string;
  boardType: string;
  visibility: string;
  writePolicy: string;
  status: string;
  sortOrder: number;
  topic: { slug: string; title: string } | null;
};

function asNode(row: Row): BoardNode {
  return {
    id: row.id,
    parentId: row.parentId,
    name: row.name,
    boardType: row.boardType as BoardNode["boardType"],
    visibility: row.visibility as BoardNode["visibility"],
    writePolicy: row.writePolicy as BoardNode["writePolicy"],
    status: row.status as BoardNode["status"],
    sortOrder: row.sortOrder,
  };
}

async function allRows(): Promise<Row[]> {
  return prisma.communityBoard.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: { topic: { select: { slug: true, title: true } } },
  });
}

export async function ensureLegacyBoards() {
  const topics = await prisma.communityTopic.findMany({
    select: { id: true, title: true, visibility: true, status: true },
    orderBy: { startsAt: "asc" },
  });
  const existing = await prisma.communityBoard.findMany({ select: { topicId: true } });
  const linked = new Set(existing.map((board: { topicId: string | null }) => board.topicId).filter(Boolean));
  let order = existing.length;
  for (const topic of topics) {
    if (linked.has(topic.id)) continue;
    await prisma.communityBoard.create({
      data: {
        name: topic.title,
        description: "",
        boardType: "DISCUSSION",
        visibility: topic.visibility === "PUBLIC" ? "PUBLIC" : "ARTISTS",
        writePolicy: "ARTISTS",
        status: topic.status === "DRAFT" ? "HIDDEN" : "ACTIVE",
        sortOrder: order,
        topicId: topic.id,
      },
    });
    order += 1;
  }
  const loose = await prisma.communityPost.count({ where: { topicId: null, boardId: null } });
  if (loose > 0) {
    const existingFree = await prisma.communityBoard.findFirst({ where: { name: "자유게시판", topicId: null } });
    if (existingFree) {
      await prisma.communityPost.updateMany({
        where: { topicId: null, boardId: null },
        data: { boardId: existingFree.id },
      });
      return;
    }
    const free = await prisma.communityBoard.create({
      data: {
        name: "자유게시판",
        description: "",
        boardType: "DISCUSSION",
        visibility: "ARTISTS",
        writePolicy: "ARTISTS",
        status: "ACTIVE",
        sortOrder: order,
      },
    });
    await prisma.communityPost.updateMany({
      where: { topicId: null, boardId: null },
      data: { boardId: free.id },
    });
  }
}

export async function listBoardTree(viewer: CommunityViewer) {
  await ensureLegacyBoards();
  const rows = await allRows();
  const nodes = rows.map(asNode);
  return rows
    .filter((row) => boardReadable(row.id, nodes, viewer))
    .map((row) => ({
      id: row.id,
      parentId: row.parentId,
      name: row.name,
      description: row.description,
      boardType: row.boardType,
      visibility: row.visibility,
      writePolicy: row.writePolicy,
      status: row.status,
      sortOrder: row.sortOrder,
      topicSlug: row.topic?.slug ?? null,
    }));
}

export async function readBoard(id: string, viewer: CommunityViewer) {
  const rows = await allRows();
  const nodes = rows.map(asNode);
  const row = rows.find((item) => item.id === id);
  if (!row || !boardReadable(id, nodes, viewer)) return null;
  const posts = row.boardType === "GROUP"
    ? []
    : await prisma.communityPost.findMany({
        where: {
          OR: [
            { boardId: row.id },
            ...(row.topicId ? [{ topicId: row.topicId }] : []),
          ],
          ...(viewer.isAdmin ? {} : { hidden: false }),
        },
        orderBy: [{ pinned: "desc" }, { createdAt: "desc" }],
        take: 80,
        include: { _count: { select: { comments: { where: { hidden: false } } } } },
      });
  const topicAccess = row.topicId
    ? await prisma.communityTopic.findUnique({
        where: { id: row.topicId },
        select: { status: true, visibility: true, submissionOpensAt: true, submissionDeadline: true },
      })
    : null;
  const submissions = row.topicId && topicAccess && (row.boardType === "ARTWORK" || row.boardType === "DISCUSSION")
    ? (await prisma.communityArtworkSubmission.findMany({
        where: { topicId: row.topicId, status: "SUBMITTED" },
        orderBy: { submittedAt: "desc" },
        take: 60,
        include: { artwork: { select: { id: true, title: true, imageUrl: true, artist: { select: { name: true, artistId: true } } } } },
      })).filter((submission: { artistUserId: string; publicConsent: boolean; status: string }) => canReadSubmission({
        artistUserId: submission.artistUserId,
        publicConsent: submission.publicConsent,
        status: submission.status,
      }, {
        status: topicAccess.status as "OPEN",
        visibility: topicAccess.visibility as "PUBLIC",
        submissionOpensAt: topicAccess.submissionOpensAt,
        submissionDeadline: topicAccess.submissionDeadline,
      }, viewer))
    : [];
  return {
    board: {
      id: row.id,
      parentId: row.parentId,
      name: row.name,
      description: row.description,
      boardType: row.boardType,
      visibility: row.visibility,
      writePolicy: row.writePolicy,
      status: row.status,
      topicSlug: row.topic?.slug ?? null,
      canWrite: boardWriteBlock(id, nodes, viewer) == null && topicAccess?.status !== "ARCHIVED" && topicAccess?.status !== "DRAFT",
    },
    posts: posts.map((post: { id: string; title: string; authorName: string; createdAt: Date; _count: { comments: number } }) => ({
      id: post.id,
      title: post.title,
      authorName: post.authorName,
      createdAt: post.createdAt.toISOString(),
      commentCount: post._count.comments,
    })),
    works: submissions.map((submission: { id: string; publicConsent: boolean; artwork: { title: string | null; imageUrl: string; artist: { name: string } } }) => ({
      id: submission.id,
      title: submission.artwork.title,
      imageUrl: releasedImageUrl(submission.artwork.imageUrl, submission.publicConsent) ?? "",
      artistName: submission.artwork.artist.name,
    })),
  };
}

export async function createBoard(viewer: CommunityViewer, input: Record<string, unknown>) {
  if (!viewer.isAdmin) throw new CommunityError(401, "unauthorized");
  const parsed = validateBoardInput(input);
  if (!parsed.ok) throw new CommunityError(400, parsed.error);
  const rows = await allRows();
  const nodes = rows.map(asNode);
  const parentError = parentMoveError("new-board", parsed.value.parentId, nodes);
  if (parentError && parentError !== "self parent") throw new CommunityError(400, parentError);
  const siblings = rows.filter((row) => row.parentId === parsed.value.parentId);
  const sortOrder = siblings.reduce((max, row) => Math.max(max, row.sortOrder), -1) + 1;
  let topicId: string | null = null;
  if (parsed.value.boardType === "ARTWORK") {
    const topic = await createBackingTopic(parsed.value.name, parsed.value.visibility);
    topicId = topic.id;
  }
  return prisma.communityBoard.create({
    data: { ...parsed.value, sortOrder, topicId, status: "ACTIVE" },
  });
}

async function createBackingTopic(name: string, visibility: string) {
  const base = slugifyTopic(name);
  let slug = base;
  let n = 2;
  while (await prisma.communityTopic.findUnique({ where: { slug } })) {
    slug = `${base}-${n}`;
    n += 1;
  }
  return prisma.communityTopic.create({
    data: {
      slug,
      title: name,
      description: name,
      question: name,
      startsAt: new Date(),
      visibility: visibility === "PUBLIC" ? "PUBLIC" : "ARTISTS",
      status: visibility === "ADMIN" ? "DRAFT" : "SUBMISSION",
    },
  });
}

export async function updateBoard(viewer: CommunityViewer, id: string, input: Record<string, unknown>) {
  if (!viewer.isAdmin) throw new CommunityError(401, "unauthorized");
  const rows = await allRows();
  const current = rows.find((row) => row.id === id);
  if (!current) throw new CommunityError(404, "not found");
  const nodes = rows.map(asNode);
  const data: {
    name?: string;
    description?: string;
    parentId?: string | null;
    visibility?: string;
    writePolicy?: string;
    status?: BoardStatus;
    sortOrder?: number;
  } = {};
  if (input.name != null || input.description != null || input.visibility != null || input.writePolicy != null) {
    const parsed = validateBoardInput({
      name: input.name ?? current.name,
      description: input.description ?? current.description,
      boardType: current.boardType,
      visibility: input.visibility ?? current.visibility,
      writePolicy: input.writePolicy ?? current.writePolicy,
      parentId: current.parentId,
    });
    if (!parsed.ok) throw new CommunityError(400, parsed.error);
    data.name = parsed.value.name;
    data.description = parsed.value.description;
    data.visibility = parsed.value.visibility;
    data.writePolicy = parsed.value.writePolicy;
  }
  if ("parentId" in input) {
    const parentId = typeof input.parentId === "string" && input.parentId.trim() ? input.parentId.trim() : null;
    const error = parentMoveError(id, parentId, nodes);
    if (error) throw new CommunityError(400, error);
    data.parentId = parentId;
    const siblings = rows.filter((row) => row.parentId === parentId && row.id !== id);
    data.sortOrder = siblings.reduce((max, row) => Math.max(max, row.sortOrder), -1) + 1;
  }
  if (input.status != null) {
    const status = String(input.status);
    if (!["ACTIVE", "HIDDEN", "ARCHIVED"].includes(status)) throw new CommunityError(400, "invalid status");
    data.status = status as BoardStatus;
  }
  if (input.direction === "up" || input.direction === "down") {
    const siblings = rows
      .filter((row) => row.parentId === current.parentId)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    const order = reorderSiblings(siblings.map((row) => row.id), id, input.direction);
    await prisma.$transaction(order.map((boardId, index) => prisma.communityBoard.update({
      where: { id: boardId },
      data: { sortOrder: index },
    })));
  }
  if (Object.keys(data).length === 0) return current;
  return prisma.communityBoard.update({ where: { id }, data });
}

export async function deleteBoard(viewer: CommunityViewer, id: string) {
  if (!viewer.isAdmin) throw new CommunityError(401, "unauthorized");
  const board = await prisma.communityBoard.findUnique({ where: { id } });
  if (!board) throw new CommunityError(404, "not found");
  const [childCount, postCount, submissionCount] = await Promise.all([
    prisma.communityBoard.count({ where: { parentId: id } }),
    prisma.communityPost.count({ where: { OR: [{ boardId: id }, ...(board.topicId ? [{ topicId: board.topicId }] : [])] } }),
    board.topicId ? prisma.communityArtworkSubmission.count({ where: { topicId: board.topicId } }) : Promise.resolve(0),
  ]);
  if (!canDeleteBoard({ childCount, postCount, submissionCount })) {
    throw new CommunityError(409, "board is not empty");
  }
  await prisma.communityBoard.delete({ where: { id } });
}

async function boardAuthorName(userId: string, role: CommunityViewer["role"]) {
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

export async function createBoardPost(viewer: CommunityViewer, boardId: string, input: Record<string, unknown>) {
  const rows = await allRows();
  const block = boardWriteBlock(boardId, rows.map(asNode), viewer);
  if (block) throw new CommunityError(block === "unauthorized" ? 401 : 403, block);
  const board = rows.find((row) => row.id === boardId);
  if (!board) throw new CommunityError(404, "not found");
  if (board.topicId) {
    const topic = await prisma.communityTopic.findUnique({ where: { id: board.topicId }, select: { status: true } });
    if (topic?.status === "ARCHIVED" || topic?.status === "DRAFT") throw new CommunityError(403, "archived");
  }
  const actor = viewer.userId ?? "admin";
  const limit = communityWriteLimit(actor, "post");
  if (!limit.allowed) throw new CommunityError(429, "too many requests");
  const title = sanitizeCommunityText(input.title, 160);
  const content = sanitizeCommunityText(input.content, 8000);
  if (!title || !content) throw new CommunityError(400, "title and content are required");
  const requestedImages = requestedCommunityImages(input);
  const storedImages = requestedImages
    ? await storeCommunityPostImages(actor, requestedImages)
    : { ok: true as const, urls: [] as string[] };
  if (!storedImages.ok) throw new CommunityError(400, storedImages.error);
  const named = viewer.userId ? await boardAuthorName(viewer.userId, viewer.role) : null;
  const identity = communityAuthorIdentity(viewer, named);
  if (!identity) throw new CommunityError(401, "unauthorized");
  return prisma.communityPost.create({
    data: {
      boardId,
      topicId: board.topicId,
      authorId: identity.authorId,
      authorName: identity.authorName,
      authorRole: communityAuthorRole(viewer.role),
      category: "general",
      kind: board.boardType === "ANNOUNCEMENT" ? "ANNOUNCEMENT" : "DISCUSSION",
      title,
      content,
      imageUrl: storedImages.urls[0] ?? null,
      imageUrls: storedImages.urls,
    },
  });
}

export async function boardAllows(boardId: string | null | undefined, viewer: CommunityViewer): Promise<boolean> {
  if (!boardId) return true;
  try {
    const rows = await allRows();
    return boardReadable(boardId, rows.map(asNode), viewer);
  } catch {
    return true;
  }
}

export async function topicBoardAllows(topicId: string, viewer: CommunityViewer): Promise<boolean> {
  try {
    const rows = await allRows();
    const linked = rows.find((row) => row.topicId === topicId);
    if (!linked) return true;
    return boardReadable(linked.id, rows.map(asNode), viewer);
  } catch {
    return true;
  }
}
