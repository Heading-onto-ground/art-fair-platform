import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = {
  id: string;
  email: string;
  role: string;
  token: string;
  expiresAt: Date;
  verifiedAt: Date | null;
  updatedAt: Date;
};

const db = vi.hoisted(() => {
  const rows: Row[] = [];
  let seq = 0;
  let tail = Promise.resolve();

  function normalize(sql: string) {
    return sql.replace(/\s+/g, " ").trim();
  }

  function select(sql: string, params: unknown[]) {
    const text = normalize(sql);
    if (text.includes('"token" = $3')) {
      return rows.filter((row) => row.email === params[0] && row.role === params[1] && row.token === params[2]);
    }
    if (text.includes('"id" = $1')) {
      return rows.filter((row) => row.id === params[0]);
    }
    return rows.filter((row) => row.email === params[0] && row.role === params[1]);
  }

  function execute(sql: string, ...params: unknown[]) {
    const text = normalize(sql);
    if (text.includes('INSERT INTO "EmailVerification"')) {
      rows.push({
        id: `row-${++seq}`,
        email: String(params[0]),
        role: String(params[1]),
        token: String(params[2]),
        expiresAt: params[3] as Date,
        verifiedAt: null,
        updatedAt: new Date(),
      });
      return 1;
    }
    if (text.includes('SET "token"')) {
      const row = rows.find((item) => item.email === params[0] && item.role === params[1] && item.verifiedAt === null);
      if (!row) return 0;
      row.token = String(params[2]);
      row.expiresAt = params[3] as Date;
      row.updatedAt = new Date();
      return 1;
    }
    if (text.includes('SET "verifiedAt"')) {
      const row = rows.find((item) => item.id === params[0] && item.token === params[1] && item.verifiedAt === null);
      if (!row) return 0;
      row.verifiedAt = new Date();
      row.updatedAt = new Date();
      return 1;
    }
    return 0;
  }

  function transaction(fn: (tx: { $queryRawUnsafe: typeof query; $executeRawUnsafe: typeof execute }) => Promise<unknown>) {
    const run = tail.then(() => fn({ $queryRawUnsafe: query, $executeRawUnsafe: execute }));
    tail = run.then(() => undefined, () => undefined);
    return run;
  }

  function query(sql: string, ...params: unknown[]) {
    return Promise.resolve(select(sql, params));
  }

  return {
    rows,
    reset() {
      rows.splice(0, rows.length);
      seq = 0;
      tail = Promise.resolve();
    },
    query,
    execute: (sql: string, ...params: unknown[]) => Promise.resolve(execute(sql, ...params)),
    transaction,
  };
});

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $queryRawUnsafe: db.query,
    $executeRawUnsafe: db.execute,
    $transaction: db.transaction,
  },
}));

import { createOrRefreshVerificationToken, getEmailVerificationState, verifyByToken } from "@/lib/emailVerification";

const roles = ["artist", "gallery", "curator"] as const;

describe("email verification store", () => {
  beforeEach(() => db.reset());

  it.each(roles)("verifies %s and then keeps that verification", async (role) => {
    const email = `${role}@example.com`;
    const issued = await createOrRefreshVerificationToken({ email, role });
    expect(issued.token).toBeTruthy();
    expect(issued.alreadyVerified).toBe(false);

    const pending = await getEmailVerificationState({ email, role });
    expect(pending.exists).toBe(true);
    expect(pending.verified).toBe(false);

    const verified = await verifyByToken({ email, role, token: issued.token || "" });
    expect(verified).toEqual({ ok: true, alreadyVerified: false });
    const again = await verifyByToken({ email, role, token: issued.token || "" });
    expect(again).toEqual({ ok: true, alreadyVerified: true });

    const state = await getEmailVerificationState({ email, role });
    expect(state.verified).toBe(true);
    const refreshed = await createOrRefreshVerificationToken({ email, role });
    expect(refreshed.alreadyVerified).toBe(true);
    expect(refreshed.token).toBeNull();
    expect(db.rows[0]?.token).toBe(issued.token);
    expect(db.rows[0]?.verifiedAt).toBeTruthy();
  });

  it("rejects an expired or unknown token without marking the email verified", async () => {
    const issued = await createOrRefreshVerificationToken({
      email: "artist@example.com",
      role: "artist",
      expiresInHours: -1,
    });
    const expired = await verifyByToken({ email: "artist@example.com", role: "artist", token: issued.token || "" });
    expect(expired).toEqual({ ok: false, reason: "expired" });
    expect(db.rows[0]?.verifiedAt).toBeNull();

    const invalid = await verifyByToken({ email: "artist@example.com", role: "artist", token: "not-the-token" });
    expect(invalid).toEqual({ ok: false, reason: "invalid" });
  });

  it("rejects a token for a different role", async () => {
    const issued = await createOrRefreshVerificationToken({ email: "person@example.com", role: "curator" });
    const wrongRole = await verifyByToken({ email: "person@example.com", role: "artist", token: issued.token || "" });
    expect(wrongRole).toEqual({ ok: false, reason: "invalid" });
    expect(db.rows[0]?.verifiedAt).toBeNull();
  });

  it("does not clear a completed verification when refresh runs at the same time", async () => {
    const issued = await createOrRefreshVerificationToken({ email: "curator@example.com", role: "curator" });
    const original = issued.token || "";
    const [verified, refreshed] = await Promise.all([
      verifyByToken({ email: "curator@example.com", role: "curator", token: original }),
      createOrRefreshVerificationToken({ email: "curator@example.com", role: "curator" }),
    ]);
    const row = db.rows[0];
    if (verified.ok) {
      expect(row?.verifiedAt).toBeTruthy();
      expect(row?.token).toBe(original);
      expect(refreshed.alreadyVerified).toBe(true);
    } else {
      expect(row?.verifiedAt).toBeNull();
      expect(row?.token).not.toBe(original);
      expect(refreshed.token).toBe(row?.token);
    }
    expect(row?.verifiedAt && row.token !== original).toBeFalsy();
  });
});
