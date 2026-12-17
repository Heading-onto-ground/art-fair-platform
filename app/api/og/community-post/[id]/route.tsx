import { ImageResponse } from "@vercel/og";
import { loadPublicSharePost } from "@/lib/share/publicCommunityPost";
import { SHARE_IMAGE_HEIGHT, SHARE_IMAGE_WIDTH, clampShareText } from "@/lib/sharePreview";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function dataUriToSrc(value: string | null): string | null {
  if (!value) return null;
  if (value.startsWith("data:image/")) return value;
  if (/^https:\/\//i.test(value) && !/instagram\.com|cdninstagram\.com|fbcdn\.net|threads\.net/i.test(value)) {
    return value;
  }
  return null;
}

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const post = await loadPublicSharePost(params.id);
  if (!post) {
    return new Response("Not found", {
      status: 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const title = clampShareText(post.title, 90) || "Community post";
  const subtitle = clampShareText(`${post.authorName} · ${post.content}`, 140) || post.authorName;
  const imageSrc = dataUriToSrc(post.imageUrl);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "#F5F4F0",
          color: "#1A1A1A",
        }}
      >
        {imageSrc ? (
          <div style={{ width: "52%", height: "100%", display: "flex", overflow: "hidden" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageSrc}
              alt=""
              style={{
                width: "100%",
                height: "100%",
                objectFit: "contain",
                background: "#E8E3DB",
              }}
            />
          </div>
        ) : null}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: imageSrc ? "48px 48px 48px 40px" : "56px 64px",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div
              style={{
                fontSize: 16,
                letterSpacing: "0.16em",
                textTransform: "uppercase",
                color: "#6F6A63",
                fontFamily: "Helvetica, Arial, sans-serif",
              }}
            >
              Community
            </div>
            <div
              style={{
                fontSize: imageSrc ? 42 : 56,
                lineHeight: 1.15,
                fontFamily: "Georgia, 'Times New Roman', serif",
              }}
            >
              {title}
            </div>
            <div
              style={{
                fontSize: 22,
                lineHeight: 1.45,
                color: "#4A4742",
                fontFamily: "Helvetica, Arial, sans-serif",
              }}
            >
              {subtitle}
            </div>
          </div>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-end",
              fontFamily: "Helvetica, Arial, sans-serif",
              color: "#6F6A63",
              fontSize: 18,
            }}
          >
            <div style={{ fontFamily: "Georgia, serif", fontSize: 26, color: "#1A1A1A", letterSpacing: "0.12em" }}>
              ROB
            </div>
            <div>Role of Bridge</div>
          </div>
        </div>
      </div>
    ),
    {
      width: SHARE_IMAGE_WIDTH,
      height: SHARE_IMAGE_HEIGHT,
      headers: {
        "Cache-Control": "public, s-maxage=600, stale-while-revalidate=86400",
      },
    }
  );
}
