export function cleanIdempotencyKey(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const key = value.trim();
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(key)) return null;
  return key;
}

export type StoredRequest = {
  content: string;
  title?: string | null;
  imageUrls?: readonly string[] | null;
  parentId?: string | null;
};

export function storedRequestMatches(stored: StoredRequest, incoming: StoredRequest): boolean {
  if ((stored.title ?? "") !== (incoming.title ?? "")) return false;
  if (stored.content !== incoming.content) return false;
  if ((stored.parentId ?? null) !== (incoming.parentId ?? null)) return false;
  const left = stored.imageUrls ?? [];
  const right = incoming.imageUrls ?? [];
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

export class IdempotencyConflictError extends Error {
  readonly status = 409;
  readonly code = "idempotency conflict";
  constructor() {
    super("idempotency conflict");
    this.name = "IdempotencyConflictError";
  }
}

export function existingRequestOrConflict<T extends StoredRequest>(stored: T, incoming: StoredRequest): T {
  if (!storedRequestMatches(stored, incoming)) throw new IdempotencyConflictError();
  return stored;
}

export function singleFlight<T>(flights: Map<string, Promise<T>>, key: string, run: () => Promise<T>): Promise<T> {
  const current = flights.get(key);
  if (current) return current;
  const promise = run().finally(() => {
    if (flights.get(key) === promise) flights.delete(key);
  });
  flights.set(key, promise);
  return promise;
}
