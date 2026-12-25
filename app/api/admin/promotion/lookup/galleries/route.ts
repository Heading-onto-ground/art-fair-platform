import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/apiGuards";
import { searchPromotionGalleries } from "@/lib/promotion/galleryLookup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { error } = requireAdminSession();
  if (error) return error;

  try {
    const url = new URL(req.url);
    const galleries = await searchPromotionGalleries({
      q: String(url.searchParams.get("q") || ""),
      country: String(url.searchParams.get("country") || ""),
      city: String(url.searchParams.get("city") || ""),
    });
    return NextResponse.json({ ok: true, galleries });
  } catch (e) {
    console.error("GET /api/admin/promotion/lookup/galleries failed:", e);
    return NextResponse.json({ ok: false, error: "server error" }, { status: 500 });
  }
}
