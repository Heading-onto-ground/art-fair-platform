import { NextResponse } from "next/server";
import { requireArtistProfile } from "@/lib/instagram/httpAuth";
import { disconnectArtist } from "@/lib/instagram/connectionService";
import { getInstagramStore } from "@/lib/instagram/store";

export const dynamic = "force-dynamic";

export async function POST() {
  const auth = await requireArtistProfile({ allowBeforeLaunch: true });
  if (!auth.ok) return auth.response;
  const store = getInstagramStore();
  await disconnectArtist(store, auth.artist.id);
  return NextResponse.json({ ok: true });
}