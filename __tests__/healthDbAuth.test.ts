import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

describe("GET /api/health/db authorization", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns 401 without admin session or cron secret", async () => {
    vi.doMock("@/lib/adminAuth", () => ({
      getAdminSession: () => null,
    }));
    vi.doMock("@/lib/cronAuth", () => ({
      isCronAuthorized: () => false,
    }));
    vi.doMock("@/lib/prisma", () => ({
      prisma: { $queryRawUnsafe: vi.fn() },
      prismaPoolInfo: { max: 1, mode: "session", port: 5432 },
    }));

    const { GET } = await import("@/app/api/health/db/route");
    const res = await GET(new Request("http://localhost/api/health/db"));
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe("unauthorized");
    expect(body.message).toBeUndefined();
    expect(body.pool).toBeUndefined();
  });

  it("returns sanitized payload for authorized callers and omits raw error text", async () => {
    vi.doMock("@/lib/adminAuth", () => ({
      getAdminSession: () => ({ email: "ops@example.com", role: "admin", isAdmin: true }),
    }));
    vi.doMock("@/lib/cronAuth", () => ({
      isCronAuthorized: () => true,
    }));
    vi.doMock("@/lib/prisma", () => ({
      prisma: {
        $queryRawUnsafe: vi.fn(async () => {
          throw new Error("(EMAXCONNSESSION) max clients reached secret-should-not-leak");
        }),
      },
      prismaPoolInfo: { max: 1, mode: "session", port: 5432 },
    }));
    vi.doMock("@/lib/prismaPoolConfig", () => ({
      describeDatabaseUrl: () => ({
        present: true,
        parseable: true,
        host: "aws-1-ap-south-1.pooler.supabase.com",
        port: 5432,
        mode: "session",
        pgbouncerFlag: false,
        connectionLimitParam: null,
      }),
      isSessionPoolerRisk: () => true,
    }));

    const { GET } = await import("@/app/api/health/db/route");
    const res = await GET(new Request("http://localhost/api/health/db"));
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.category).toBe("connection_saturation");
    expect(body.message).toBeUndefined();
    expect(JSON.stringify(body).includes("secret-should-not-leak")).toBe(false);
    expect(JSON.stringify(body).includes("ops@example.com")).toBe(false);
  });
});
