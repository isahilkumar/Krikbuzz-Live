/**
 * Sliding-window per-key rate limiter (default: 5 requests per 10 seconds).
 * Returns { allowed, remaining, retryAfterSeconds }.
 */
export function createSlidingWindowLimiter({ maxRequests = 5, windowMs = 10_000 } = {}) {
  const buckets = new Map(); // key -> number[] timestamps

  // Periodically prune stale buckets to prevent memory growth
  const prune = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) buckets.delete(key);
      else buckets.set(key, fresh);
    }
  }, Math.max(windowMs, 30_000));
  prune.unref?.();

  return {
    consume(key) {
      const now = Date.now();
      const cutoff = now - windowMs;
      const existing = (buckets.get(key) || []).filter((t) => t > cutoff);

      if (existing.length >= maxRequests) {
        const oldest = existing[0];
        const retryAfterMs = Math.max(250, oldest + windowMs - now);
        buckets.set(key, existing);
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
          retryAfterMs,
        };
      }

      existing.push(now);
      buckets.set(key, existing);
      return {
        allowed: true,
        remaining: maxRequests - existing.length,
        retryAfterSeconds: 0,
        retryAfterMs: 0,
      };
    },
    reset() {
      buckets.clear();
    },
    close() {
      clearInterval(prune);
    },
  };
}
