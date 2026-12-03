import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = getServerSession();
  if (!session || session.role !== "artist") {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const profile = await prisma.artistProfile.findUnique({
    where: { userId: session.userId },
    select: { id: true },
  });

  const [posts, comments, collaborations] = await Promise.all([
    prisma.communityPost.findMany({
      where: { authorId: session.userId, hidden: false },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        title: true,
        createdAt: true,
        topic: { select: { title: true } },
      },
    }),
    prisma.communityComment.findMany({
      where: { authorId: session.userId, hidden: false },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { id: true, content: true, createdAt: true, postId: true },
    }),
    profile
      ? prisma.exhibitionArtist.findMany({
          where: {
            artistId: profile.id,
            status: { not: "declined" },
            exhibition: { createdBy: { not: profile.id } },
          },
          orderBy: { createdAt: "desc" },
          take: 30,
          select: {
            id: true,
            createdAt: true,
            exhibition: { select: { id: true, title: true } },
          },
        })
      : Promise.resolve([]),
  ]);

  return NextResponse.json({
    posts: posts.map((post: { id: string; title: string; createdAt: Date; topic: { title: string } | null }) => ({
      id: post.id,
      title: post.title,
      context: post.topic?.title ?? "",
      createdAt: post.createdAt.toISOString(),
      href: `/community/posts/${post.id}`,
    })),
    comments: comments.map((comment: { id: string; content: string; createdAt: Date; postId: string }) => ({
      id: comment.id,
      content: comment.content,
      createdAt: comment.createdAt.toISOString(),
      href: `/community/posts/${comment.postId}`,
    })),
    collaborations: collaborations.map((entry: { id: string; createdAt: Date; exhibition: { id: string; title: string } }) => ({
      id: entry.id,
      title: entry.exhibition.title,
      createdAt: entry.createdAt.toISOString(),
      href: `/exhibitions/${entry.exhibition.id}`,
    })),
  });
}
