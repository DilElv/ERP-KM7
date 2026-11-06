/**
 * Rate limiter Redis dengan fallback memori.
 *
 * Redis membuat limit konsisten lintas route, restart, dan instance aplikasi.
 * Fallback memori dipakai hanya bila Redis sedang tidak dapat dihubungi.
 */

import { getRedisClient } from '@/lib/redis';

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

function checkMemoryRateLimit(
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

export async function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
  try {
    const redis = await getRedisClient();
    if (redis) {
      const redisKey = `km7:rate-limit:${key}`;
      const count = await redis.incr(redisKey);
      if (count === 1) await redis.pExpire(redisKey, windowMs);
      const ttlMs = await redis.pTTL(redisKey);

      if (count > limit) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.max(1, Math.ceil(Math.max(ttlMs, 1) / 1000)),
        };
      }

      return {
        allowed: true,
        remaining: Math.max(limit - count, 0),
        retryAfterSeconds: 0,
      };
    }
  } catch (error) {
    console.warn('[rate-limit] Redis gagal, memakai fallback memori:', error);
  }

  return checkMemoryRateLimit(key, limit, windowMs);
}
