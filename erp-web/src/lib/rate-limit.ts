/**
 * Rate limiter ringan berbasis memori.
 *
 * Cocok untuk satu instance VPS KM7 saat ini. Bila aplikasi nanti diskalakan
 * ke beberapa instance, ganti penyimpanan ini dengan Redis agar limit tetap
 * konsisten lintas server.
 */

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
let lastCleanupAt = 0;

function cleanup(now: number) {
  if (now - lastCleanupAt < 60_000) return;
  lastCleanupAt = now;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

export function requestIp(req: Request | undefined): string {
  // Nginx production mengisi X-Real-IP dari alamat TCP klien. Prioritaskan
  // header ini agar klien tidak dapat memilih bucket sendiri lewat XFF.
  const realIp = req?.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  const forwarded = req?.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return 'unknown';
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now();
  cleanup(now);
  const current = buckets.get(key);

  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: Math.max(limit - 1, 0), retryAfterSeconds: 0 };
  }

  if (current.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    };
  }

  current.count += 1;
  return {
    allowed: true,
    remaining: Math.max(limit - current.count, 0),
    retryAfterSeconds: 0,
  };
}
