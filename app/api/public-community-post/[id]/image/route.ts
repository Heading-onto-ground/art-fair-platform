import { NextResponse } from "next/server";
import { loadPublicSharePost } from "@/lib/share/publicCommunityPost";
import { safeShareImageRedirectUrl } from "@/lib/sharePreview";

export const dynamic = "force-dynamic";
export const preferredRegion = "bom1";

function decodeDataUri(dataUri: string): { mime: string; bytes: Buffer } | null {
  if (!dataUri.startsWith("data:")) return null;
  const comma = dataUri.indexOf(",");
  if (comma < 0) return null;
  const meta = dataUri.slice(5, comma);
  const payload = dataUri.slice(comma + 1);
  const mime = (meta.split(";")[0] || "application/octet-stream").toLowerCase();
  const isBase64 = meta.toLowerCase().includes("base64");
  try {
    const bytes = isBase64 ? Buffer.from(payload, "base64") : Buffer.from(decodeURIComponent(payload), "utf8");
    return { mime, bytes };
  } catch {
    return null;
  }
}

/** Serves the first public community-post image for crawlers. Hidden posts return 404. */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const post = await loadPublicSharePost(params.id);
  const value = String(post?.imageUrl || "").trim();
  if (!post || !value) {
    return NextResponse.json({ error: "not found" }, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }
  if (value.startsWith("data:")) {
    const decoded = decodeDataUri(value);
    if (!decoded) {
      return NextResponse.json({ error: "invalid image" }, { status: 400, headers: { "Cache-Control": "private, no-store" } });
    }
    return new NextResponse(new Uint8Array(decoded.bytes), {
      status: 200,
      headers: {
        "Content-Type": decoded.mime.startsWith("image/") ? decoded.mime : "image/jpeg",
        "Cache-Control": "public, s-maxage=600, stale-while-revalidate=86400",
      },
    });
  }
  const redirectTo = safeShareImageRedirectUrl(value);
  if (redirectTo) {
    return NextResponse.redirect(redirectTo, {
      status: 302,
      headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=86400" },
    });
  }
  return NextResponse.json({ error: "not found" }, { status: 404, headers: { "Cache-Control": "private, no-store" } });
}
