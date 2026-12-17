import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { redirect } from "next/navigation";
import { loadPublicSharePost } from "@/lib/share/publicCommunityPost";
import {
  SHARE_IMAGE_HEIGHT,
  SHARE_IMAGE_WIDTH,
  clampShareText,
  communityPostShareImagePath,
} from "@/lib/sharePreview";
import { crawlRobots, pageMetadata } from "@/lib/seo";
import { pinnedLocale } from "@/lib/history/requestLocale";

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

/** Legacy path. Keep metadata for old shared links, then send people to the current post URL. */
export default async function CommunityPostPage({ params }: { params: { id: string } }) {
  const post = await loadPublicSharePost(params.id);
  if (!post) notFound();
  redirect(`/community/posts/${params.id}`);
}
