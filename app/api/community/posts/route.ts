import { NextRequest, NextResponse } from "next/server";
import { getServerSession, getProfileByUserId } from "@/lib/auth";
import {
  listPosts,
  createPost,
  serializePost,
  type PostCategory,
} from "@/app/data/community";
import { communityWriteLimit, sanitizeCommunityText, validateCommunityImage } from "@/lib/community/policy";
import { storeArtworkImage } from "@/lib/artworkStorage";

export const dynamic = "force-dynamic";

const VALID_CATEGORIES: PostCategory[] = [
  "general",
  "critique",
  "collaboration",
  "tips",
  "exhibition",
  "inspiration",
  "find_collab",
  "art_chat",
  "daily",
  "meetup",
  "find_exhibit",
];

/** GET — list posts (optional ?category=xxx) */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const cat = searchParams.get("category") as PostCategory | null;
    const validCat = cat && VALID_CATEGORIES.includes(cat) ? cat : undefined;

    const session = getServerSession();
    const posts = await listPosts(validCat);
    const serialized = posts.map((p) => serializePost(p, session?.userId));

    return NextResponse.json({ posts: serialized });
  } catch (e) {
    console.error("GET /api/community/posts error:", e);
    return NextResponse.json({ error: "server error" }, { status: 500 });
  }
}

/** POST — create new post */
export async function POST(req: NextRequest) {
  try {
    const session = getServerSession();
    if (!session) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const profile = await getProfileByUserId(session.userId);
    const body = await req.json();
    const { category, title, content, imageUrl } = body;

    const limit = communityWriteLimit(session.userId, "post");
    if (!limit.allowed) {
      return NextResponse.json({ error: "too many requests" }, { status: 429 });
    }

    const safeTitle = sanitizeCommunityText(title, 160);
    const safeContent = sanitizeCommunityText(content, 8000);
    if (!safeTitle || !safeContent) {
      return NextResponse.json(
        { error: "Title and content are required" },
        { status: 400 }
      );
    }

    if (!VALID_CATEGORIES.includes(category)) {
      return NextResponse.json(
        { error: "Invalid category" },
        { status: 400 }
      );
    }

    const authorName =
      profile?.name || session.email || "Anonymous";

    let storedImage: string | undefined;
    if (typeof imageUrl === "string" && imageUrl.trim()) {
      const image = validateCommunityImage(imageUrl);
      if (!image.ok) return NextResponse.json({ error: image.error }, { status: 400 });
      const stored = await storeArtworkImage(session.userId, image.value, { disclosure: "private" });
      if (!stored.ok) return NextResponse.json({ error: stored.error }, { status: 400 });
      storedImage = stored.url;
    }

    const post = await createPost({
      authorId: session.userId,
      authorName,
      authorRole: session.role as "artist" | "gallery",
      category,
      title: safeTitle,
      content: safeContent,
      imageUrl: storedImage,
    });

    return NextResponse.json({
      post: serializePost(post, session.userId),
    });
  } catch (e) {
    console.error("POST /api/community/posts error:", e);
    return NextResponse.json({ error: "server error" }, { status: 500 });
  }
}
