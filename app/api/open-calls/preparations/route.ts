import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { readPreparationsForArtist } from "@/lib/openCall/preparationStore";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = getServerSession();
  if (!session || session.role !== "artist") {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const preparations = await readPreparationsForArtist(session.userId);
    return NextResponse.json({ preparations });
  } catch (error) {
    console.error("GET /api/open-calls/preparations failed:", error);
    return NextResponse.json({ error: "server error" }, { status: 500 });
  }
}
