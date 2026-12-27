import { NextResponse } from "next/server";
import { requireArtistProfile } from "@/lib/instagram/httpAuth";
import { getInstagramStore } from "@/lib/instagram/store";
import { publicConnectionStatus } from "@/lib/instagram/apiDto";
import { instagramPublicFeedEnabled } from "@/lib/discover/contentSource";
import { resolveLoginProviderKind } from "@/lib/instagram/providers";
import { instagramConnectionAllowed } from "@/lib/instagram/releaseGate";
import { getDeletionLedger } from "@/lib/instagram/deletionLedger";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireArtistProfile({ allowBeforeLaunch: true });
  if (!auth.ok) return auth.response;
  if (!instagramConnectionAllowed(auth.artist)) {
    return NextResponse.json(
      { connected: false, available: false },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  const store = getInstagramStore();
  const conn = await store.getConnectionByArtist(auth.artist.id);
  const held = conn ? await getDeletionLedger().isHeld(conn.igUserId) : false;
  return NextResponse.json(
    {
      ...publicConnectionStatus(held ? null : conn),
      available: true,
      deletionHeld: held,
      loginProvider: resolveLoginProviderKind(),
      publicationGate: {
        discoverInstagramPublicFeed: process.env.DISCOVER_INSTAGRAM_PUBLIC_FEED ?? "off",
        metaUseCaseApproved: process.env.META_USE_CASE_APPROVED ?? "no",
        publicFeedEnabled: instagramPublicFeedEnabled(),
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
