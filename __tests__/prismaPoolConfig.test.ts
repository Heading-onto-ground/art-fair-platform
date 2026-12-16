import { describe, expect, it } from "vitest";
import {
  describeDatabaseUrl,
  isSessionPoolerRisk,
  resolvePoolMax,
} from "@/lib/prismaPoolConfig";

describe("prismaPoolConfig", () => {
  it("defaults production pool max to 1", () => {
    expect(resolvePoolMax({ nodeEnv: "production" })).toBe(1);
    expect(resolvePoolMax({ nodeEnv: "development" })).toBe(10);
    expect(resolvePoolMax({ envPoolMax: "2", nodeEnv: "production" })).toBe(2);
  });

  it("detects supabase session vs transaction pooler without exposing secrets", () => {
    const session = describeDatabaseUrl(
      "postgresql://postgres.vvdxsample:secret@aws-1-ap-south-1.pooler.supabase.com:5432/postgres"
    );
    expect(session.mode).toBe("session");
    expect(session.port).toBe(5432);
    expect(isSessionPoolerRisk(session)).toBe(true);
    expect(JSON.stringify(session).includes("secret")).toBe(false);

    const tx = describeDatabaseUrl(
      "postgresql://postgres.vvdxsample:secret@aws-1-ap-south-1.pooler.supabase.com:6543/postgres?pgbouncer=true"
    );
    expect(tx.mode).toBe("transaction");
    expect(tx.pgbouncerFlag).toBe(true);
    expect(isSessionPoolerRisk(tx)).toBe(false);
  });
});
