export type DbErrorCategory =
  | "connection_saturation"
  | "transient"
  | "auth_rejected"
  | "schema"
  | "unknown";

function errorText(error: unknown): string {
  if (!error) return "";
  if (typeof error === "string") return error;
  if (error instanceof Error) {
    const cause =
      error.cause instanceof Error
        ? error.cause.message
        : error.cause
          ? String(error.cause)
          : "";
    return `${error.name} ${error.message} ${cause}`;
  }
  if (typeof error === "object") {
    const o = error as Record<string, unknown>;
    return [o.code, o.message, o.severity, JSON.stringify(o)].filter(Boolean).join(" ");
  }
  return String(error);
}

export function classifyDbError(error: unknown): DbErrorCategory {
  const text = errorText(error);
  const lower = text.toLowerCase();

  if (
    /emaxconnsession/i.test(text) ||
    /max clients reached/i.test(text) ||
    /max clients are limited to pool_size/i.test(text) ||
    /too many connections/i.test(text) ||
    /\b53300\b/.test(text)
  ) {
    return "connection_saturation";
  }

  if (
    /econnreset|etimedout|econnrefused|enotfound|eai_again|57p01|connection terminated|server closed the connection|timeout/i.test(
      lower
    )
  ) {
    return "transient";
  }

  if (/28p01|28000|password authentication failed|p1000/i.test(lower)) {
    return "auth_rejected";
  }

  if (/does not exist|undefined column|42703|42p01/i.test(lower)) {
    return "schema";
  }

  return "unknown";
}

export function isTransientDbFailure(error: unknown): boolean {
  const cat = classifyDbError(error);
  return cat === "connection_saturation" || cat === "transient";
}

export function publicDbFailurePayload(error: unknown): {
  error: "temporary_unavailable" | "server error";
  category: DbErrorCategory;
  status: 503 | 500;
} {
  const category = classifyDbError(error);
  if (category === "connection_saturation" || category === "transient") {
    return { error: "temporary_unavailable", category, status: 503 };
  }
  return { error: "server error", category, status: 500 };
}
