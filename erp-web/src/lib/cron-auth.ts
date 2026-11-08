/**
 * Otorisasi endpoint cron (systemd timer / scheduler eksternal).
 *
 * Menerima header `x-cron-secret` (env `CRON_SECRET`) ATAU API key admin.
 * Di mode development tanpa `CRON_SECRET`, endpoint dibuka agar mudah diuji.
 */

import crypto from 'node:crypto';

function safeEqual(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function bearerOrHeader(req: Request): string | null {
  const direct = req.headers.get('x-cron-secret');
  if (direct) return direct;
  const auth = req.headers.get('authorization');
  if (auth?.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim();
  return null;
}

export function isCronRequest(req: Request): boolean {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const adminKey = process.env.ADMIN_API_KEY?.trim();
  const provided = bearerOrHeader(req);

  if (cronSecret && safeEqual(provided, cronSecret)) return true;
  if (adminKey && safeEqual(provided, adminKey)) return true;
  if (!cronSecret && !adminKey && process.env.NODE_ENV !== 'production') return true;
  return false;
}
