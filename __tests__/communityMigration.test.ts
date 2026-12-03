import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(resolve(__dirname, "../prisma/sql/add-community-topics-v8.sql"), "utf8");
const boardSql = readFileSync(resolve(__dirname, "../prisma/sql/add-community-boards-v8.sql"), "utf8");
const notifySql = readFileSync(resolve(__dirname, "../prisma/sql/add-notify-community-preference.sql"), "utf8");
const curatorListSql = readFileSync(resolve(__dirname, "../prisma/sql/set-curator-list-private-default.sql"), "utf8");

describe("community schema migration", () => {
  it("only adds community structure and can be applied again", () => {
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS");
    expect(sql).toContain("EXCEPTION WHEN duplicate_object THEN NULL");
    expect(sql).not.toMatch(/\bDROP\s+(TABLE|COLUMN)\b/i);
    expect(sql).not.toMatch(/\bDELETE\s+FROM\b/i);
    expect(sql).not.toMatch(/\bTRUNCATE\b/i);
    expect(sql).not.toContain("CommunityParticipation");
    expect(sql).not.toContain("notify_new_community_post");
  });

  it("keeps new required columns compatible with the previous application", () => {
    expect(sql).toContain(`"kind" TEXT NOT NULL DEFAULT 'DISCUSSION'`);
    expect(sql).toContain(`"hidden" BOOLEAN NOT NULL DEFAULT false`);
    expect(sql).toContain(`"topicId" TEXT`);
    expect(sql).toContain(`"parentId" TEXT`);
  });

  it("adds hierarchical boards without removing existing posts", () => {
    expect(boardSql).toContain(`CREATE TABLE IF NOT EXISTS "CommunityBoard"`);
    expect(boardSql).toContain(`ADD COLUMN IF NOT EXISTS "boardId"`);
    expect(boardSql).toContain("EXCEPTION WHEN duplicate_object THEN NULL");
    expect(boardSql).not.toMatch(/\bDROP\s+(TABLE|COLUMN)\b/i);
    expect(boardSql).not.toMatch(/\bDELETE\s+FROM\b/i);
    expect(boardSql).not.toMatch(/\bTRUNCATE\b/i);
    expect(boardSql).not.toContain("르비에포크");
  });

  it("adds the community notification preference without changing existing rows", () => {
    expect(notifySql).toContain(`ADD COLUMN IF NOT EXISTS "notify_new_community_post" BOOLEAN NOT NULL DEFAULT FALSE`);
    expect(notifySql).toContain(`ALTER TABLE "ArtistProfile"`);
    expect(notifySql).toContain(`ALTER TABLE "GalleryProfile"`);
    expect(notifySql).not.toMatch(/\bDROP\s+(TABLE|COLUMN)\b/i);
    expect(notifySql).not.toMatch(/\bUPDATE\b/i);
    expect(notifySql).not.toMatch(/\bDELETE\s+FROM\b/i);
  });

  it("makes new curator lists private without rewriting existing rows", () => {
    expect(curatorListSql).toContain(`ALTER TABLE "CuratorList" ALTER COLUMN "isPublic" SET DEFAULT false`);
    expect(curatorListSql).not.toMatch(/\bUPDATE\b/i);
    expect(curatorListSql).not.toMatch(/\bDELETE\s+FROM\b/i);
    const schema = readFileSync(resolve(__dirname, "../prisma/schema.prisma"), "utf8");
    expect(schema).toMatch(/model CuratorList[\s\S]*isPublic\s+Boolean\s+@default\(false\)/);
    expect(readFileSync(resolve(__dirname, "../app/api/curator/lists/route.ts"), "utf8")).toContain("isPublic === true");
  });
});
