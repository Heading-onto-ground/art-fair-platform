import { describe, expect, it } from "vitest";
import { classifyDbError, isTransientDbFailure, publicDbFailurePayload } from "@/lib/dbErrors";

describe("dbErrors", () => {
  it("classifies EMAXCONNSESSION as connection saturation", () => {
    const err = new Error(
      "(EMAXCONNSESSION) max clients reached in session mode - max clients are limited to pool_size: 15"
    );
    expect(classifyDbError(err)).toBe("connection_saturation");
    expect(isTransientDbFailure(err)).toBe(true);
    expect(publicDbFailurePayload(err)).toMatchObject({
      error: "temporary_unavailable",
      status: 503,
      category: "connection_saturation",
    });
  });

  it("keeps unknown errors as 500 server error", () => {
    const err = new Error("unexpected boom");
    expect(classifyDbError(err)).toBe("unknown");
    expect(publicDbFailurePayload(err).status).toBe(500);
  });

  it("classifies schema missing-column errors", () => {
    expect(classifyDbError(new Error('The column `(not available)` does not exist'))).toBe("schema");
  });
});
