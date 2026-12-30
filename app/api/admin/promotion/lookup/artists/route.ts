import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/apiGuards";
import { searchArtistProfiles } from "@/lib/promotion/store";
import { isMissingPromotionSchema } from "@/lib/promotion/schemaError";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { error } = requireAdminSession();
  if (error) return error;

  try {
    const url = new URL(req.url);
    const q = String(url.searchParams.get("q") || "");
    const artists = await searchArtistProfiles(q);
    return NextResponse.json({
      ok: true,
      artists: artists.map((artist) => ({
        id: artist.id,
        artistId: artist.artistId,
        name: artist.name,
        country: artist.country,
        city: artist.city,
        instagram: artist.instagram,
        artistEntity: artist.artistEntity,
        enrollmentId: artist.promotionEnrollment?.id ?? null,
        enrollmentStatus: artist.promotionEnrollment?.status ?? null,
      })),
    });
  } catch (e) {
    if (isMissingPromotionSchema(e)) {
      return NextResponse.json({ ok: false, error: "schema_missing" }, { status: 503 });
    }
    console.error("GET /api/admin/promotion/lookup/artists failed:", e);
    return NextResponse.json({ ok: false, error: "server error" }, { status: 500 });
  }
}
