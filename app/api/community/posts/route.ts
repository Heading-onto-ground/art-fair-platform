import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import {
  listPosts,
  serializePost,
  type PostCategory,
} from "@/app/data/community";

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

/** POST is closed. Older clients used this address to create a post without a request key. */
export function POST() {
  return NextResponse.json(
    { error: "This write address is closed. Create a post from the board." },
    { status: 405, headers: { Allow: "GET" } },
  );
}
