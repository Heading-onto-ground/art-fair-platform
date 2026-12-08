import { NextResponse } from "next/server";
import { readBoard } from "@/lib/community/boardStore";
import { communityJsonError, currentCommunityViewer } from "@/lib/community/viewer";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    const url = new URL(req.url);
    const detail = await readBoard(params.id, currentCommunityViewer(), {
      page: url.searchParams.get("page"),
      q: url.searchParams.get("q"),
      field: url.searchParams.get("field"),
    });
    if (!detail) return NextResponse.json({ error: "not found" }, { status: 404 });
    return NextResponse.json(detail);
  } catch (error) {
    return communityJsonError(error);
  }
}
