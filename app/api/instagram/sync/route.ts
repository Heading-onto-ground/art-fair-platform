import { NextRequest, NextResponse } from "next/server";
import { AUTO_SYNC_PAGE } from "@/lib/instagram/autoSync";
import { requireArtistProfile } from "@/lib/instagram/httpAuth";
import { runManualSync, updateSyncSettings } from "@/lib/instagram/connectionService";
import { getInstagramStore } from "@/lib/instagram/store";
import type { SyncMode } from "@/lib/instagram/types";

export const dynamic = "force-dynamic";

/** POST /api/instagram/sync — manual sync only (no scheduler). */
export async function POST(req: NextRequest) {
  const auth = await requireArtistProfile();
  if (!auth.ok) return auth.response;
  const parsed = await req.json().catch(() => ({}));
  const body = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};

  try {
    const store = getInstagramStore();
    if (body.syncMode || body.syncTags || body.autoSyncSince !== undefined) {
      const mode = body.syncMode ? (String(body.syncMode) as SyncMode) : undefined;
      const tags = Array.isArray(body.syncTags) ? body.syncTags.slice(0, 50).map((t: unknown) => String(t)) : undefined;
      const autoSyncSince =
        body.autoSyncSince === null ? null : body.autoSyncSince ? new Date(String(body.autoSyncSince)) : undefined;
      await updateSyncSettings(store, auth.artist.id, {
        syncMode: mode,
        syncTags: tags,
        autoSyncSince,
      });
    }

    const selected = Array.isArray(body.selectedExternalIds)
      ? body.selectedExternalIds.map((id: unknown) => String(id))
      : undefined;

    const result = await runManualSync(store, auth.artist.id, {
      selectedExternalIds: selected,
      budget: AUTO_SYNC_PAGE,
      usageSource: "manual",
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    const raw = e instanceof Error ? e.message : "";
    const msg = /^[a-z][a-z0-9_]{0,63}$/.test(raw) ? raw : "sync_failed";
    const status =
      msg === "api_budget_exceeded" || msg === "daily_cap_unset" || msg === "rate_limited"
        ? 429
        : msg === "sync_in_progress" || msg === "connection_changed"
          ? 409
          : 400;
    return NextResponse.json({ ok: false, error: msg }, { status });
  }
}
