import { ImageResponse } from "@vercel/og";
import { SHARE_IMAGE_HEIGHT, SHARE_IMAGE_WIDTH } from "@/lib/sharePreview";

export const runtime = "edge";
export const dynamic = "force-dynamic";
export const preferredRegion = "bom1";

function readParam(url: URL, key: string, max: number): string {
  return String(url.searchParams.get(key) || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const title = readParam(url, "title", 120) || "ROB";
  const subtitle = readParam(url, "subtitle", 160);
  const eyebrow = readParam(url, "eyebrow", 80) || "ROB";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          background: "linear-gradient(160deg, #F5F4F0 0%, #E8E3DB 55%, #D8D2C8 100%)",
          color: "#1A1A1A",
          fontFamily: "Georgia, 'Times New Roman', serif",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 18, maxWidth: 980 }}>
          <div
            style={{
              fontSize: 18,
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              color: "#6F6A63",
              fontFamily: "Helvetica, Arial, sans-serif",
            }}
          >
            {eyebrow}
          </div>
          <div style={{ fontSize: 64, lineHeight: 1.12, fontWeight: 400 }}>{title}</div>
          {subtitle ? (
            <div
              style={{
                fontSize: 28,
                lineHeight: 1.45,
                color: "#4A4742",
                fontFamily: "Helvetica, Arial, sans-serif",
                maxWidth: 920,
              }}
            >
              {subtitle}
            </div>
          ) : null}
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            fontFamily: "Helvetica, Arial, sans-serif",
            color: "#6F6A63",
            fontSize: 20,
            letterSpacing: "0.08em",
          }}
        >
          <div style={{ fontFamily: "Georgia, serif", fontSize: 28, color: "#1A1A1A", letterSpacing: "0.12em" }}>
            ROB
          </div>
          <div>Role of Bridge</div>
        </div>
      </div>
    ),
    {
      width: SHARE_IMAGE_WIDTH,
      height: SHARE_IMAGE_HEIGHT,
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    }
  );
}
