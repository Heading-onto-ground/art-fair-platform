/**
 * Run after restoring the application database, before reopening traffic.
 * Requires DATABASE_URL and an independent INSTAGRAM_DELETION_LEDGER_URL.
 * Without --apply it only reports how many connections would be removed.
 */
async function main() {
  if (!process.env.DATABASE_URL || !process.env.INSTAGRAM_DELETION_LEDGER_URL) {
    throw new Error("database_and_independent_deletion_ledger_required");
  }
  process.env.INSTAGRAM_STORE = "sql";
  process.env.INSTAGRAM_REQUIRE_DELETION_LEDGER = "1";
  const { getSqlInstagramStore } = await import("../lib/instagram/store/sql");
  const { getDeletionLedger, reapplyDeletionHolds } = await import("../lib/instagram/deletionLedger");
  const { prisma } = await import("../lib/prisma");
  try {
    const store = getSqlInstagramStore();
    const ledger = getDeletionLedger();
    if (process.argv.includes("--apply")) {
      const removed = await reapplyDeletionHolds(store, ledger);
      console.log(JSON.stringify({ applied: true, removed }));
    } else {
      let held = 0;
      for (const conn of await store.listConnections()) {
        if (await ledger.isHeld(conn.igUserId)) held += 1;
      }
      console.log(JSON.stringify({ applied: false, held }));
    }
  } finally {
    await prisma.$disconnect();
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(String(error instanceof Error ? error.message : error).replace(/postgres(?:ql)?:\/\/\S+/gi, "[database]"));
    process.exit(1);
  });
