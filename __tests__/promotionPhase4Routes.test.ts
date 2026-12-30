import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const requireAdminSession = vi.fn();
const listRelationships = vi.fn();
const writeRelationship = vi.fn();

vi.mock("@/lib/apiGuards", () => ({ requireAdminSession: () => requireAdminSession() }));
vi.mock("@/lib/promotion/relationshipStore", () => ({
  listRelationships: (...args: unknown[]) => listRelationships(...args),
  writeRelationship: (...args: unknown[]) => writeRelationship(...args),
}));

import { GET, PATCH, POST } from "@/app/api/admin/promotion/enrollments/[id]/relationships/route";

const url = "http://localhost/api/admin/promotion/enrollments/e1/relationships";

describe("promotion phase 4 routes", () => {
  beforeEach(() => vi.resetAllMocks());

  it("rejects unauthenticated reads and writes", async () => {
    requireAdminSession.mockReturnValue({
      admin: null,
      error: NextResponse.json({ error: "unauthorized" }, { status: 401 }),
    });
    const responses = await Promise.all([
      GET(new Request(url), { params: { id: "e1" } }),
      POST(new Request(url, { method: "POST", body: "{}" }), { params: { id: "e1" } }),
      PATCH(new Request(url, { method: "PATCH", body: "{}" }), { params: { id: "e1" } }),
    ]);
    expect(responses.map((r) => r.status)).toEqual([401, 401, 401]);
    expect(listRelationships).not.toHaveBeenCalled();
    expect(writeRelationship).not.toHaveBeenCalled();
  });

  it("records the authenticated administrator as the operator", async () => {
    requireAdminSession.mockReturnValue({ admin: { email: "admin@rob-roleofbridge.com" }, error: null });
    writeRelationship.mockResolvedValue({ reply: { id: "r1" } });
    const res = await POST(
      new Request(url, { method: "POST", body: JSON.stringify({ kind: "reply", recordedBy: "someone-else" }) }),
      { params: { id: "e1" } },
    );
    expect(res.status).toBe(201);
    expect(writeRelationship).toHaveBeenCalledWith("e1", expect.any(Object), "admin@rob-roleofbridge.com");
  });

  it("does not collect mail or send messages", () => {
    for (const file of [
      "lib/promotion/relationshipStore.ts",
      "app/api/admin/promotion/enrollments/[id]/relationships/route.ts",
      "app/admin/promotion/[id]/RelationshipDesk.tsx",
    ]) {
      const source = readFileSync(resolve(file), "utf8");
      expect(source).not.toMatch(/lib\/(outreach|mail|email|instagram)/i);
      expect(source).not.toContain("sendMail");
    }
  });
});
