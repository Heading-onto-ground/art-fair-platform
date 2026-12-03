import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function removed() {
  return NextResponse.json({ ok: false, error: "artist_ritual_removed" }, { status: 410 });
}

export async function GET() {
  return removed();
}

export async function POST() {
  return removed();
}
