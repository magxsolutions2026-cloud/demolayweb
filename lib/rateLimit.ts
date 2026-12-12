import 'server-only';

const buckets = new Map<string, number[]>();

/**
 * Sliding-window limit kept in memory per server instance. Not perfect on serverless (each instance has
 * its own memory), but it stops one device from flooding the public forms. Returns true when over the limit.
 */
export function rateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  buckets.set(key, recent);
  if (buckets.size > 5000) {
    for (const [k, times] of buckets) if (times.every((t) => now - t >= windowMs)) buckets.delete(k);
  }
  return recent.length > max;
}

export function clientIp(request: Request): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown';
}

/** True when `key` already has `max` hits inside the window (checks without counting a new hit). */
export function isLimited(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  return (buckets.get(key) ?? []).filter((t) => now - t < windowMs).length >= max;
}

/** Counts one hit for `key` (e.g. a failed sign-in) without checking the limit. */
export function recordHit(key: string): void {
  buckets.set(key, [...(buckets.get(key) ?? []), Date.now()]);
}
