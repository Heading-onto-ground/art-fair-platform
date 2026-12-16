import crypto from "crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { Role } from "@/lib/auth";

let ensured = false;

export async function ensureEmailVerificationTable() {
  if (ensured) return;
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "EmailVerification" (
      "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
      "email" TEXT NOT NULL,
      "role" TEXT NOT NULL,
      "token" TEXT NOT NULL,
      "expiresAt" TIMESTAMP(3) NOT NULL,
      "verifiedAt" TIMESTAMP(3),
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "EmailVerification_pkey" PRIMARY KEY ("id")
    );
  `);
  await prisma.$executeRawUnsafe(
    `CREATE UNIQUE INDEX IF NOT EXISTS "EmailVerification_email_role_key" ON "EmailVerification" ("email", "role");`
  );
  await prisma.$executeRawUnsafe(
    `CREATE UNIQUE INDEX IF NOT EXISTS "EmailVerification_token_key" ON "EmailVerification" ("token");`
  );
  ensured = true;
}

type VerificationRow = {
  id: string;
  token: string;
  verifiedAt: Date | null;
  expiresAt: Date;
};

export async function createOrRefreshVerificationToken(input: {
  email: string;
  role: Role;
  expiresInHours?: number;
}): Promise<{ token: string | null; expiresAt: Date; alreadyVerified: boolean }> {
  await ensureEmailVerificationTable();
  const email = input.email.trim().toLowerCase();
  const token = crypto.randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + (input.expiresInHours ?? 24) * 60 * 60 * 1000);

  return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const existing = (await tx.$queryRawUnsafe(
      `SELECT "id", "token", "verifiedAt", "expiresAt" FROM "EmailVerification" WHERE "email" = $1 AND "role" = $2 FOR UPDATE`,
      email,
      input.role
    )) as VerificationRow[];
    const row = existing[0];
    if (row?.verifiedAt) {
      return { token: null, expiresAt: row.expiresAt, alreadyVerified: true };
    }
    if (!row) {
      await tx.$executeRawUnsafe(
        `INSERT INTO "EmailVerification" ("email", "role", "token", "expiresAt", "verifiedAt", "updatedAt") VALUES ($1, $2, $3, $4, NULL, NOW())`,
        email,
        input.role,
        token,
        expiresAt
      );
      return { token, expiresAt, alreadyVerified: false };
    }
    const updated = await tx.$executeRawUnsafe(
      `UPDATE "EmailVerification" SET "token" = $3, "expiresAt" = $4, "updatedAt" = NOW() WHERE "email" = $1 AND "role" = $2 AND "verifiedAt" IS NULL`,
      email,
      input.role,
      token,
      expiresAt
    );
    if (Number(updated) === 0) {
      const again = (await tx.$queryRawUnsafe(
        `SELECT "id", "token", "verifiedAt", "expiresAt" FROM "EmailVerification" WHERE "email" = $1 AND "role" = $2`,
        email,
        input.role
      )) as VerificationRow[];
      if (again[0]?.verifiedAt) {
        return { token: null, expiresAt: again[0].expiresAt, alreadyVerified: true };
      }
    }
    return { token, expiresAt, alreadyVerified: false };
  });
}

export async function getEmailVerificationState(input: { email: string; role: Role }) {
  await ensureEmailVerificationTable();
  const email = input.email.trim().toLowerCase();
  const rows = (await prisma.$queryRawUnsafe(
    `SELECT "verifiedAt", "expiresAt", "updatedAt" FROM "EmailVerification" WHERE "email" = $1 AND "role" = $2 LIMIT 1;`,
    email,
    input.role
  )) as Array<{ verifiedAt: Date | null; expiresAt: Date; updatedAt: Date }>;
  if (rows.length === 0) {
    return {
      exists: false,
      verified: false,
      expired: false,
      expiresAt: null as Date | null,
      updatedAt: null as Date | null,
    };
  }
  const row = rows[0];
  // Once verified, login should remain allowed even after token expiry.
  // Expiry only matters for unverified tokens.
  const verified = !!row.verifiedAt;
  const expired = !verified && row.expiresAt.getTime() <= Date.now();
  return {
    exists: true,
    verified,
    expired,
    expiresAt: row.expiresAt,
    updatedAt: row.updatedAt,
  };
}

export async function verifyByToken(input: { email: string; role: Role; token: string }) {
  await ensureEmailVerificationTable();
  const email = input.email.trim().toLowerCase();
  const token = input.token.trim();
  return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const rows = (await tx.$queryRawUnsafe(
      `SELECT "id", "token", "verifiedAt", "expiresAt" FROM "EmailVerification" WHERE "email" = $1 AND "role" = $2 AND "token" = $3 FOR UPDATE`,
      email,
      input.role,
      token
    )) as VerificationRow[];
    const row = rows[0];
    if (!row) {
      return { ok: false as const, reason: "invalid" as const };
    }
    if (row.verifiedAt) {
      return { ok: true as const, alreadyVerified: true as const };
    }
    if (row.expiresAt.getTime() <= Date.now()) {
      return { ok: false as const, reason: "expired" as const };
    }
    const updated = await tx.$executeRawUnsafe(
      `UPDATE "EmailVerification" SET "verifiedAt" = NOW(), "updatedAt" = NOW() WHERE "id" = $1 AND "token" = $2 AND "verifiedAt" IS NULL`,
      row.id,
      token
    );
    if (Number(updated) === 0) {
      const again = (await tx.$queryRawUnsafe(
        `SELECT "id", "token", "verifiedAt", "expiresAt" FROM "EmailVerification" WHERE "id" = $1`,
        row.id
      )) as VerificationRow[];
      if (again[0]?.verifiedAt) {
        return { ok: true as const, alreadyVerified: true as const };
      }
      return { ok: false as const, reason: "invalid" as const };
    }
    return { ok: true as const, alreadyVerified: false as const };
  });
}

