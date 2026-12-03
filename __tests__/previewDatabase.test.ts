import { describe, expect, it } from "vitest";
import { previewDatabaseBlocked } from "@/lib/previewDatabase";

const isolated = "postgresql://preview:secret@ep-example.ap-southeast-1.aws.neon.tech/v8_preview";
const production = "postgresql://preview:secret@db.vvdxexample.supabase.co/postgres";

describe("preview database isolation", () => {
  it("allows production and local builds to use their own database", () => {
    expect(previewDatabaseBlocked("production", production)).toBe(false);
    expect(previewDatabaseBlocked(undefined, "postgresql://v8tester:secret@127.0.0.1:54329/community_v8_test")).toBe(false);
  });

  it("refuses a preview build that points at production or an unnamed database", () => {
    expect(previewDatabaseBlocked("preview", production)).toBe(true);
    expect(previewDatabaseBlocked("preview", "postgresql://preview:secret@ep-example.neon.tech/neondb")).toBe(true);
    expect(previewDatabaseBlocked("preview", "")).toBe(true);
  });

  it("accepts the isolated preview database", () => {
    expect(previewDatabaseBlocked("preview", isolated)).toBe(false);
  });
});
