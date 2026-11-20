import "server-only";

interface RateBucket {
  timestamps: number[];
}

const store = new Map<string, RateBucket>();

function pruneStore(now: number, maxWindowMs: number) {
  if (store.size < 500) return;
  for (const [key, bucket] of store.entries()) {
    const fresh = bucket.timestamps.filter((ts) => now - ts < maxWindowMs);
    if (fresh.length === 0) {
      store.delete(key);
    } else {
      bucket.timestamps = fresh;
    }
  }
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "local";
}

export function checkRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
}): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  pruneStore(now, params.windowMs);

  const existing = store.get(params.key) ?? { timestamps: [] };
  existing.timestamps = existing.timestamps.filter((ts) => now - ts < params.windowMs);

  if (existing.timestamps.length >= params.limit) {
    const oldest = existing.timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + params.windowMs - now) / 1000));
    store.set(params.key, existing);
    return { allowed: false, retryAfterSeconds };
  }

  existing.timestamps.push(now);
  store.set(params.key, existing);
  return { allowed: true, retryAfterSeconds: 0 };
}

