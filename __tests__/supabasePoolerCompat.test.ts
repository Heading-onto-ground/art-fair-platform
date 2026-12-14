import { describe, expect, it } from "vitest";
import { describeDatabaseUrl } from "@/lib/prismaPoolConfig";
import { assessSupabasePoolerCompat } from "@/lib/supabasePoolerCompat";

describe("supabasePoolerCompat", () => {
  it("blocks session-mode runtime URLs", () => {
    const shape = describeDatabaseUrl(
      "postgresql://postgres.vvdx:x@aws-1-ap-south-1.pooler.supabase.com:5432/postgres"
    );
    const assessment = assessSupabasePoolerCompat(shape);
    expect(assessment.recommendedRuntimeMode).toBe("transaction");
    expect(assessment.pgbouncerParamRecommended).toBe(true);
    expect(assessment.adapterPgSupported).toBe(true);
    expect(assessment.blockers.some((b) => b.includes("session pooler"))).toBe(true);
  });

  it("warns when transaction mode lacks pgbouncer=true", () => {
    const shape = describeDatabaseUrl(
      "postgresql://postgres.vvdx:x@aws-1-ap-south-1.pooler.supabase.com:6543/postgres"
    );
    const assessment = assessSupabasePoolerCompat(shape);
    expect(assessment.blockers).toHaveLength(0);
    expect(assessment.warnings.some((w) => w.includes("pgbouncer=true"))).toBe(true);
  });

  it("accepts transaction mode with pgbouncer=true as doc-aligned", () => {
    const shape = describeDatabaseUrl(
      "postgresql://postgres.vvdx:x@aws-1-ap-south-1.pooler.supabase.com:6543/postgres?pgbouncer=true"
    );
    const assessment = assessSupabasePoolerCompat(shape);
    expect(assessment.blockers).toHaveLength(0);
    expect(assessment.pgbouncerParamRecommended).toBe(true);
  });
});
