import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cleanIdempotencyKey, existingRequestOrConflict, IdempotencyConflictError, singleFlight, storedRequestMatches } from "@/lib/community/idempotency";

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe("community duplicate writes", () => {
  it("accepts one client key and ignores a short or empty key", () => {
    expect(cleanIdempotencyKey("abc")).toBeNull();
    expect(cleanIdempotencyKey("post-key-1")).toBe("post-key-1");
    expect(cleanIdempotencyKey("  post-key-1  ")).toBe("post-key-1");
  });

  it("runs one save when the same comment is submitted twice at once", async () => {
    const flights = new Map<string, Promise<{ id: string }>>();
    let creates = 0;
    const run = () => singleFlight(flights, "same-comment", async () => {
      creates += 1;
      await new Promise((resolve) => setTimeout(resolve, 20));
      return { id: "comment-1" };
    });
    const [first, second] = await Promise.all([run(), run()]);
    expect(creates).toBe(1);
    expect(first).toBe(second);
  });

  it("allows the same text again when the request key is new", async () => {
    const flights = new Map<string, Promise<{ authorId: string; key: string; content: string }>>();
    const rows: { authorId: string; key: string; content: string }[] = [];
    const save = (authorId: string, key: string, content: string) => singleFlight(flights, `${authorId}|${key}`, async () => {
      const stored = rows.find((row) => row.authorId === authorId && row.key === key);
      if (stored) return existingRequestOrConflict(stored, { content });
      const created = { authorId, key, content };
      rows.push(created);
      return created;
    });
    const first = await save("member-a", "key-1", "같은 문장");
    const intentional = await save("member-a", "key-2", "같은 문장");
    const otherMember = await save("member-b", "key-2", "같은 문장");
    const retry = await save("member-a", "key-1", "같은 문장");
    expect(intentional).not.toBe(first);
    expect(otherMember.authorId).toBe("member-b");
    expect(retry).toBe(first);
    await expect(save("member-a", "key-1", "다른 문장")).rejects.toBeInstanceOf(IdempotencyConflictError);
    expect(rows).toHaveLength(3);
    expect(first.content).toBe("같은 문장");
    expect(storedRequestMatches(
      { title: "제목", content: "본문", imageUrls: ["a.jpg"] },
      { title: "제목", content: "본문", imageUrls: ["b.jpg"] },
    )).toBe(false);
  });

  it("keeps the request-key index out of the first user request", () => {
    const migration = readFileSync("prisma/sql/add-community-idempotency.sql", "utf8");
    const rollback = readFileSync("prisma/sql/rollback-community-idempotency.sql", "utf8");
    const runtimeFiles = [
      "lib/prisma.ts",
      "app/artist/profile/save/route.ts",
      ...sourceFiles("lib/community"),
      ...sourceFiles("app/api/community"),
      ...sourceFiles("app/community"),
      ...sourceFiles("app/admin/community"),
    ];
    const runtime = runtimeFiles.map((file) => readFileSync(file, "utf8")).join("\n");
    expect(runtime).not.toMatch(/\bALTER\s+TABLE\b/i);
    expect(runtime).not.toMatch(/\bCREATE\s+TABLE\b/i);
    expect(runtime).not.toMatch(/\bCREATE\s+(UNIQUE\s+)?INDEX\b/i);
    expect(readFileSync("app/api/admin/db-setup/route.ts", "utf8")).not.toContain("CommunityPost");
    const order = readFileSync("prisma/sql/community-migration-order.sql", "utf8");
    expect(order.indexOf("add-community-reading-room.sql")).toBeLessThan(order.indexOf("add-community-idempotency.sql"));
    expect(order.indexOf("add-community-topics-v8.sql")).toBeLessThan(order.indexOf("add-community-reading-room.sql"));
    expect(order).not.toContain(";");
    expect(migration).toContain(`ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT`);
    expect(migration).not.toContain(`"idempotencyKey" TEXT NOT NULL`);
    expect(migration).toContain(`WHERE "idempotencyKey" IS NOT NULL`);
    expect(migration).toContain("duplicate community comment idempotency keys");
    expect(migration).toContain("duplicate community post idempotency keys");
    expect(migration).toContain(`CREATE UNIQUE INDEX IF NOT EXISTS "CommunityComment_authorId_idempotencyKey_key"`);
    expect(migration).toContain(`CREATE UNIQUE INDEX IF NOT EXISTS "CommunityPost_authorId_idempotencyKey_key"`);
    expect(migration).not.toMatch(/\bDELETE\s+FROM\b/i);
    expect(migration).not.toMatch(/\bDROP\s+(TABLE|COLUMN|INDEX)\b/i);
    expect(rollback).not.toMatch(/\bDELETE\s+FROM\b/i);
    expect(rollback).not.toMatch(/\bDROP\s+(TABLE|COLUMN|INDEX)\b/i);
    expect(rollback).not.toMatch(/\bTRUNCATE\b/i);
    expect(rollback).toContain("request keys stay");
    const screen = readFileSync("app/components/community/PostScreen.tsx", "utf8");
    const compose = readFileSync("app/components/community/ComposeScreen.tsx", "utf8");
    const comments = readFileSync("lib/community/service.ts", "utf8");
    const posts = readFileSync("lib/community/postNumber.ts", "utf8");
    const admin = readFileSync("app/admin/community/page.tsx", "utf8");
    expect(migration).not.toMatch(/DELETE FROM/i);
    expect(comments).not.toContain("DUPLICATE_WINDOW_MS");
    expect(posts).not.toContain("DUPLICATE_WINDOW_MS");
    expect(comments.indexOf("discussBlock")).toBeLessThan(comments.indexOf("saveCommunityComment"));
    expect(screen).toContain("copy.posting");
    expect(screen).toContain("sendingRef");
    expect(compose).toContain("submitLock");
    expect(compose).toContain("idempotencyKey");
    expect(compose).toContain("imageUrls");
    const legacyPosts = readFileSync("app/api/community/posts/route.ts", "utf8");
    expect(legacyPosts).toContain("export async function GET");
    expect(legacyPosts).toContain("status: 405");
    expect(legacyPosts).not.toContain("createPost");
    const commentRoute = readFileSync("app/api/community/posts/[id]/comment/route.ts", "utf8");
    expect(commentRoute).toContain("cleanIdempotencyKey");
    expect(commentRoute).toContain("commentOnPost");
    const service = readFileSync("lib/community/service.ts", "utf8");
    expect(service).toContain("parentCommentId");
    expect(service).toContain("allocateTopicSlug");
    expect(readFileSync("lib/community/postNumber.ts", "utf8")).toContain("pg_advisory_xact_lock");
    expect(admin).toContain("예술 독서 모임");
    expect(admin.toLowerCase()).not.toContain("slug");
  });
});
