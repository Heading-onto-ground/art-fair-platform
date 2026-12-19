import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/adminAuth";
import { getServerSession } from "@/lib/auth";
import { IdempotencyConflictError } from "@/lib/community/idempotency";
import { CommunityError } from "@/lib/community/service";
import type { CommunityViewer } from "@/lib/community/policy";

export function currentCommunityViewer(): CommunityViewer {
  const session = getServerSession();
  const admin = getAdminSession();
  return {
    userId: session?.userId ?? null,
    role: session?.role ?? null,
    isAdmin: Boolean(admin),
  };
}

export function communityJsonError(error: unknown) {
  if (error instanceof CommunityError || error instanceof IdempotencyConflictError) {
    return NextResponse.json({ error: error.code }, { status: error.status });
  }
  console.error(error);
  return NextResponse.json({ error: "server error" }, { status: 500 });
}
