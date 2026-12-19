import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { BOARD_PAGE_SIZE, boardPageCount, boardSearchFilter, parseBoardListQuery } from "@/lib/community/boardList";
import { communityAuthorIdentity, communityAuthorRole, communityWriteLimit, sanitizeCommunityText } from "@/lib/community/policy";
import { requestedCommunityImages, storeCommunityPostImages, visiblePostImages } from "@/lib/community/postImages";
import { cleanIdempotencyKey } from "@/lib/community/idempotency";
import { createNumberedCommunityPost } from "@/lib/community/postNumber";
import type { CommunityViewer } from "@/lib/community/policy";
import { CommunityError } from "@/lib/community/service";
import { currentRoomTopic, READING_ROOM_NAME, TOPIC_ROOM_NAME } from "@/lib/community/rooms";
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

const legacyBoardState: { task: Promise<void> | null; at: number } = { task: null, at: 0 };

export function ensureLegacyBoards() {
  if (legacyBoardState.task && Date.now() - legacyBoardState.at < 60_000) return legacyBoardState.task;
  legacyBoardState.at = Date.now();
  legacyBoardState.task = ensureLegacyBoardsNow().catch((error: unknown) => {
    legacyBoardState.task = null;
    throw error;
  });
  return legacyBoardState.task;
}

async function ensureLegacyBoardsNow() {
  const topics = await prisma.communityTopic.findMany({
    select: { id: true, title: true, visibility: true, status: true },
    orderBy: { startsAt: "asc" },
  });
  const existing = await prisma.communityBoard.findMany({ select: { topicId: true, description: true } });
  const linked = new Set(existing.map((board: { topicId: string | null }) => board.topicId).filter(Boolean));
  const remembered = new Set(
    existing
      .map((board: { description: string }) => board.description.startsWith("archived-topic:") ? board.description.slice("archived-topic:".length) : "")
      .filter(Boolean),
  );
  let order = existing.length;
  for (const topic of topics) {
    if (linked.has(topic.id) || remembered.has(topic.id)) continue;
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
    } else {
    const free = await prisma.communityBoard.create({
      data: {
        name: "자유게시판",
        description: "",
        boardType: "DISCUSSION",
        visibility: "PUBLIC",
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
  await ensureCommunityRooms();
}

type RoomTopic = { id: string; room: string; status: string; startsAt: Date };
type RoomBoard = { id: string; name: string; topicId: string | null; status: string; description: string };

async function rememberTopic(topicId: string) {
  const marker = `archived-topic:${topicId}`;
  const existing = await prisma.communityBoard.findFirst({ where: { description: marker }, select: { id: true } });
  if (existing) return;
  await prisma.communityBoard.create({
    data: {
      name: "이전 기록",
      description: marker,
      boardType: "DISCUSSION",
      visibility: "PUBLIC",
      writePolicy: "ARTISTS",
      status: "HIDDEN",
      sortOrder: 9999,
    },
  });
}

async function releaseTopic(boards: RoomBoard[], topicId: string, keepId: string | null) {
  const other = boards.find((item) => item.topicId === topicId && item.id !== keepId);
  if (!other) return;
  await prisma.communityBoard.update({
    where: { id: other.id },
    data: { topicId: null, status: "HIDDEN", description: `archived-topic:${topicId}` },
  });
  other.topicId = null;
  other.description = `archived-topic:${topicId}`;
}

async function pointNamedBoard(boards: RoomBoard[], current: RoomTopic | null, name: string) {
  const otherRoom = name === TOPIC_ROOM_NAME ? READING_ROOM_NAME : TOPIC_ROOM_NAME;
  let board = boards.find((item) => item.name === name) ?? null;
  if (!board && current) {
    const linked = boards.find((item) => item.topicId === current.id && item.name !== "자유게시판" && item.name !== otherRoom) ?? null;
    if (linked) {
      await prisma.communityBoard.update({ where: { id: linked.id }, data: { name, status: "ACTIVE" } });
      linked.name = name;
      board = linked;
    }
  }
  if (!board && current) {
    await releaseTopic(boards, current.id, null);
    const created = await prisma.communityBoard.create({
      data: {
        name,
        description: "",
        boardType: "DISCUSSION",
        visibility: "PUBLIC",
        writePolicy: "ARTISTS",
        status: "ACTIVE",
        sortOrder: boards.length,
        topicId: current.id,
      },
    });
    board = { id: created.id, name: created.name, topicId: created.topicId, status: created.status, description: created.description };
    boards.push(board);
    return;
  }
  if (board && !current && board.topicId) {
    await rememberTopic(board.topicId);
    await prisma.communityBoard.update({ where: { id: board.id }, data: { topicId: null } });
    board.topicId = null;
    return;
  }
  if (!board || !current || board.topicId === current.id) return;
  if (board.topicId) await rememberTopic(board.topicId);
  await releaseTopic(boards, current.id, board.id);
  if (board.topicId) {
    await prisma.communityBoard.update({ where: { id: board.id }, data: { topicId: null } });
  }
  await prisma.communityBoard.update({
    where: { id: board.id },
    data: { topicId: current.id, status: "ACTIVE" },
  });
  board.topicId = current.id;
}

export async function ensureCommunityRooms() {
  const topics = await prisma.communityTopic.findMany({
    select: { id: true, room: true, status: true, startsAt: true },
    orderBy: { startsAt: "desc" },
  }) as RoomTopic[];
  const boards = await prisma.communityBoard.findMany({
    select: { id: true, name: true, topicId: true, status: true, description: true },
  }) as RoomBoard[];
  await pointNamedBoard(boards, currentRoomTopic(topics, "topic"), TOPIC_ROOM_NAME);
  await pointNamedBoard(boards, currentRoomTopic(topics, "reading"), READING_ROOM_NAME);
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

export async function readBoard(id: string, viewer: CommunityViewer, query: { page?: string | null; q?: string | null; field?: string | null } = {}) {
  const rows = await allRows();
  const nodes = rows.map(asNode);
  const row = rows.find((item) => item.id === id);
  if (!row || !boardReadable(id, nodes, viewer)) return null;
  const listQuery = parseBoardListQuery(query);
  const search = boardSearchFilter(listQuery.field, listQuery.q);
  const where: Prisma.CommunityPostWhereInput = {
    AND: [
      row.topicId ? { topicId: row.topicId } : { boardId: row.id },
      ...(viewer.isAdmin ? [] : [{ hidden: false }]),
      ...(search ? [search] : []),
    ],
  };
  const requestedPage = listQuery.page;
  const [total, firstPosts, topicAccess] = row.boardType === "GROUP"
    ? [0, [], null] as const
    : await Promise.all([
        prisma.communityPost.count({ where }),
        prisma.communityPost.findMany({
          where,
          orderBy: [{ createdAt: "desc" }, { boardNumber: "desc" }],
          skip: (requestedPage - 1) * BOARD_PAGE_SIZE,
          take: BOARD_PAGE_SIZE,
          include: { _count: { select: { comments: { where: { hidden: false } } } } },
        }),
        row.topicId
          ? prisma.communityTopic.findUnique({
              where: { id: row.topicId },
              select: { status: true, visibility: true, submissionOpensAt: true, submissionDeadline: true },
            })
          : Promise.resolve(null),
      ]);
  const totalPages = boardPageCount(total);
  const page = Math.min(requestedPage, totalPages);
  const posts = page === requestedPage || row.boardType === "GROUP"
    ? firstPosts
    : await prisma.communityPost.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { boardNumber: "desc" }],
        skip: (page - 1) * BOARD_PAGE_SIZE,
        take: BOARD_PAGE_SIZE,
        include: { _count: { select: { comments: { where: { hidden: false } } } } },
      });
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
    posts: posts.map((post: {
      id: string;
      boardNumber: number | null;
      title: string;
      authorName: string;
      createdAt: Date;
      viewCount: number;
      imageUrls: string[];
      imageUrl: string | null;
      _count: { comments: number };
    }) => ({
      id: post.id,
      boardNumber: post.boardNumber,
      title: post.title,
      authorName: post.authorName,
      createdAt: post.createdAt.toISOString(),
      commentCount: post._count.comments,
      viewCount: post.viewCount,
      hasImage: visiblePostImages(post.imageUrls, post.imageUrl).length > 0,
    })),
    page,
    pageSize: BOARD_PAGE_SIZE,
    total,
    totalPages,
    q: listQuery.q,
    field: listQuery.field,
    works: [],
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
  if (parsed.value.boardType === "ARTWORK") throw new CommunityError(400, "artwork boards removed");
  const topicId: string | null = null;
  return prisma.communityBoard.create({
    data: { ...parsed.value, sortOrder, topicId, status: "ACTIVE" },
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
  return createNumberedCommunityPost(boardId, {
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
    idempotencyKey: cleanIdempotencyKey(input.idempotencyKey),
  });
}

export async function postIsReadable(boardId: string | null | undefined, topicId: string | null | undefined, viewer: CommunityViewer): Promise<boolean> {
  if (!boardId && !topicId) return true;
  try {
    const rows = await allRows();
    const nodes = rows.map(asNode);
    if (boardId && !boardReadable(boardId, nodes, viewer)) return false;
    if (topicId) {
      const linked = rows.find((row) => row.topicId === topicId);
      if (linked && !boardReadable(linked.id, nodes, viewer)) return false;
    }
    return true;
  } catch {
    return true;
  }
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
  const allowed = await topicsReadable([topicId], viewer);
  return allowed.has(topicId);
}

export async function topicsReadable(topicIds: string[], viewer: CommunityViewer): Promise<Set<string>> {
  try {
    const rows = await allRows();
    const nodes = rows.map(asNode);
    const allowed = new Set<string>();
    for (const topicId of topicIds) {
      const linked = rows.find((row) => row.topicId === topicId);
      if (!linked || boardReadable(linked.id, nodes, viewer)) allowed.add(topicId);
    }
    return allowed;
  } catch {
    return new Set(topicIds);
  }
}
