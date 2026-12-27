/**
 * Prisma stores DateTime as TIMESTAMP WITHOUT TIME ZONE and writes UTC digits.
 * node-pg otherwise reads those digits in the machine's local zone, which shifts
 * Korea by nine hours. Append Z so the instant does not depend on the host.
 */
export function parseStoredUtcTimestamp(value: string): Date {
  const trimmed = value.trim();
  const normalized = trimmed.includes("T") ? trimmed : trimmed.replace(" ", "T");
  const zoned = /(?:z|[+-]\d{2}:?\d{2})$/i.test(normalized) ? normalized : `${normalized}Z`;
  return new Date(zoned);
}
