import { NextResponse } from "next/server";
import { sendDeadlineReminders } from "@/lib/community/service";
import { getAdminSession } from "@/lib/adminAuth";
import { communityJsonError } from "@/lib/community/viewer";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    if (!getAdminSession()) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    return NextResponse.json(await sendDeadlineReminders());
  } catch (error) {
    return communityJsonError(error);
  }
}
