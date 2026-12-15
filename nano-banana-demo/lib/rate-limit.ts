type Bucket = { stamps: number[] };

const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 8;
const buckets = new Map<string, Bucket>();

export function rateLimit(key: string): { ok: true } | { ok: false; retryAfter: number } {
  const now = Date.now();
  const bucket = buckets.get(key) ?? { stamps: [] };
  bucket.stamps = bucket.stamps.filter((t) => now - t < WINDOW_MS);
  if (bucket.stamps.length >= MAX_PER_WINDOW) {
    const retryAfter = Math.ceil((WINDOW_MS - (now - bucket.stamps[0])) / 1000);
    buckets.set(key, bucket);
    return { ok: false, retryAfter: Math.max(1, retryAfter) };
  }
  bucket.stamps.push(now);
  buckets.set(key, bucket);
  return { ok: true };
}
