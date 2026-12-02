import { NextRequest, NextResponse } from "next/server";
import { listCommunityHome, listTopics } from "@/lib/community/service";
import { communityJsonError, currentCommunityViewer } from "@/lib/community/viewer";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const scope = new URL(req.url).searchParams.get("scope") === "archive" ? "archive" : "active";
    const viewer = currentCommunityViewer();
    if (new URL(req.url).searchParams.get("view") === "home" && scope === "active") {
      return NextResponse.json(await listCommunityHome(viewer));
    }
    return NextResponse.json({ topics: await listTopics(viewer, scope) });
  } catch (error) {
    return communityJsonError(error);
  }
}
