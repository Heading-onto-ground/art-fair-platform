import { NextResponse } from "next/server";
import { autoSyncStartDecision, readDailyCallCap, startOfUtcDay } from "@/lib/instagram/apiBudget";
import { AUTO_SYNC_PAGE, autoSyncEnabled, runAutomaticSyncBatch } from "@/lib/instagram/autoSync";
import { isCronAuthorized } from "@/lib/cronAuth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Automatic Instagram sync. Disabled unless INSTAGRAM_AUTO_SYNC=on,
 * and refused until INSTAGRAM_DAILY_CALL_CAP is set.
 * This path is not listed in vercel.json, so it does not run on a schedule.
 * Authorization is checked before any database or Graph work.
 */
export async function GET(req: Request) {
  if (!isCronAuthorized(req, { allowAdminSession: false, allowDevWithoutSecret: false })) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const enabled = autoSyncEnabled();
  const cap = readDailyCallCap();
  if (!enabled || cap === null) {
    const decision = autoSyncStartDecision({ enabled, cap, used: 0 });
    return NextResponse.json({ enabled, ran: 0, blocked: decision.run ? null : decision.reason });
  }
  if (process.env.INSTAGRAM_STORE !== "sql") {
    return NextResponse.json({ enabled: true, ran: 0, blocked: "usage_ledger_required" });
  }

  const { instagramAutomationAllowed } = await import("@/lib/instagram/releaseGate");
  if (!instagramAutomationAllowed()) {
    return NextResponse.json({ enabled: true, ran: 0, blocked: "instagram_not_released" });
  }

  const { getInstagramStore } = await import("@/lib/instagram/store");
  const { getSqlUsageLedger } = await import("@/lib/instagram/store/sql");
  const { getAccountSyncLock } = await import("@/lib/instagram/syncLock");
  const { runManualSync } = await import("@/lib/instagram/connectionService");
  const { getDeletionLedger, reapplyDeletionHolds } = await import("@/lib/instagram/deletionLedger");

  const now = new Date();
  const ledger = getSqlUsageLedger();
  const used = await ledger.usedSince(startOfUtcDay(now));
  const decision = autoSyncStartDecision({ enabled: true, cap, used });
  if (!decision.run) {
    return NextResponse.json({ enabled: true, ran: 0, blocked: decision.reason, used, cap });
  }

  const store = getInstagramStore();
  await reapplyDeletionHolds(store, getDeletionLedger());
  const lock = getAccountSyncLock();
  const connections = await store.listConnections();
  const result = await runAutomaticSyncBatch({
    connections,
    now,
    enabled: true,
    lock,
    sync: (artistProfileId) =>
      runManualSync(store, artistProfileId, {
        budget: AUTO_SYNC_PAGE,
        lock,
        heldLock: true,
        usageSource: "auto",
      }),
    markConnection: async (row) => {
      // Never restore a connection that was disconnected or deleted during this batch.
      const original = connections.find((c) => c.id === row.id);
      if (!original) return;
      if (store.updateConnectionIfCurrent) {
        await store.updateConnectionIfCurrent(original, {
          status: row.status,
          lastSyncAt: row.lastSyncAt,
          lastSyncError: row.lastSyncError,
        });
      }
    },
  });
  const after = await ledger.usedSince(startOfUtcDay(now));
  return NextResponse.json({ ...result, calls: Math.max(0, after - used), cap });
}
