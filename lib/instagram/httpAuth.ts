import { NextResponse } from "next/server";
import { getServerSession, getProfileByUserId } from "@/lib/auth";
import type { ArtistProfile } from "@/lib/auth";
import { testHostArtistAllowed } from "./testHost";
import { instagramConnectionAllowed } from "./releaseGate";

export async function requireArtistProfile(options: { allowBeforeLaunch?: boolean } = {}): Promise<
  { ok: true; artist: ArtistProfile } | { ok: false; response: NextResponse }
> {
  const session = getServerSession();
  if (!session || session.role !== "artist") {
    return { ok: false, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
  }
  const profile = await getProfileByUserId(session.userId);
  if (!profile || profile.role !== "artist") {
    return { ok: false, response: NextResponse.json({ error: "artist_profile_missing" }, { status: 404 }) };
  }
  if (!testHostArtistAllowed(profile)) {
    return { ok: false, response: NextResponse.json({ error: "test_host_artist_not_allowed" }, { status: 403 }) };
  }
  if (!options.allowBeforeLaunch && !instagramConnectionAllowed(profile)) {
    return { ok: false, response: NextResponse.json({ error: "instagram_not_released" }, { status: 403 }) };
  }
  return { ok: true, artist: profile };
}