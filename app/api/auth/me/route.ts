import { NextResponse } from "next/server";
import { getServerSession, getProfileByUserId } from "@/lib/auth";
import { publicDbFailurePayload } from "@/lib/dbErrors";
import { logDbFailure } from "@/lib/opsLog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sanitizeProfile(profile: any, lite: boolean) {
  if (!profile) return null;
  if (!lite) return profile;

  // TopBar and lightweight callers don't need heavy text/blob-like fields.
  const cloned = { ...profile };
  delete (cloned as any).bio;
  delete (cloned as any).profileImage;

  const portfolioUrl = String((cloned as any).portfolioUrl || "");
  if (portfolioUrl.startsWith("data:")) {
    delete (cloned as any).portfolioUrl;
  }
  return cloned;
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const lite = searchParams.get("lite") === "1";
    const session = getServerSession();

    if (!session) {
      const res = NextResponse.json(
        { session: null, profile: null },
        { status: 200 }
      );
      // Auth responses must never enter shared caches (CDN / intermediary).
      res.headers.set("Cache-Control", "private, no-store");
      return res;
    }

    const profile = await getProfileByUserId(session.userId);

    const res = NextResponse.json(
      { session, profile: sanitizeProfile(profile ?? null, lite) },
      { status: 200 }
    );
    // private + short TTL only for browser; no shared cache.
    res.headers.set(
      "Cache-Control",
      lite ? "private, max-age=20, stale-while-revalidate=60" : "private, no-store"
    );
    return res;
  } catch (e) {
    logDbFailure("GET /api/auth/me", e, req.headers.get("x-vercel-id"));
    const failure = publicDbFailurePayload(e);
    const details =
      process.env.NODE_ENV !== "production"
        ? e instanceof Error
          ? e.message
          : String(e)
        : undefined;
    // Do not claim session:null on DB outage — that looks like a logout.
    return NextResponse.json(
      { error: failure.error, category: failure.category, details },
      { status: failure.status }
    );
  }
}
