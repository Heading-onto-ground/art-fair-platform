import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PostScreen from "@/app/components/community/PostScreen";
import { getPost, serializePost } from "@/app/data/community";
import { canReadPost, canReadTopic, type TopicAccess } from "@/lib/community/policy";
import { currentCommunityViewer } from "@/lib/community/viewer";
import { loadPublicSharePost } from "@/lib/share/publicCommunityPost";
import {
  SHARE_IMAGE_HEIGHT,
  SHARE_IMAGE_WIDTH,
  clampShareText,
  communityPostShareImagePath,
} from "@/lib/sharePreview";
import { crawlRobots, pageMetadata } from "@/lib/seo";
import { pinnedLocale } from "@/lib/history/requestLocale";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const post = await loadPublicSharePost(params.id);
  if (!post) {
    return {
      title: { absolute: "Community | ROB" },
      robots: crawlRobots(false, true),
    };
  }
  const description =
    clampShareText(`${post.authorName} · ${post.content}`, 160) ||
    clampShareText(post.content, 160) ||
    "A community post on ROB.";
  return pageMetadata({
    title: `${post.title} | ROB`,
    description,
    path: `/community/posts/${params.id}`,
    image: communityPostShareImagePath(params.id),
    imageAlt: post.title,
    imageWidth: SHARE_IMAGE_WIDTH,
    imageHeight: SHARE_IMAGE_HEIGHT,
    type: "article",
    localeUrl: pinnedLocale(),
  });
}

export default async function CommunityTopicPostPage({ params }: { params: { id: string } }) {
  const post = await getPost(params.id);
  if (!post) notFound();
  const viewer = currentCommunityViewer();
  const topic = post.topic ?? null;
  const access: TopicAccess | null = topic
    ? {
        status: topic.status as TopicAccess["status"],
        visibility: topic.visibility as TopicAccess["visibility"],
        submissionOpensAt: topic.submissionOpensAt,
        submissionDeadline: topic.submissionDeadline,
      }
    : null;
  if (access && !canReadTopic(access, viewer)) notFound();
  if (!canReadPost(post, access, viewer)) notFound();
  const { postIsReadable } = await import("@/lib/community/boardStore");
  if (!(await postIsReadable(post.boardId, post.topicId, viewer))) notFound();
  return (
    <PostScreen
      id={params.id}
      initialPost={serializePost(post, viewer.userId ?? undefined)}
      initialTopic={topic ? { slug: topic.slug, title: topic.title, status: topic.status, room: topic.room } : null}
    />
  );
}
