/**
 * Penjagaan akses (guard) untuk endpoint admin.
 *
 * Dua jalur diterima:
 *   1. **Sesi NextAuth** dengan role `ADMIN` (dipakai browser/dashboard).
 *   2. **API key statis** `ADMIN_API_KEY` (dipakai mesin: n8n, script, cURL).
 *
 * Di mode development, bila `ADMIN_API_KEY` kosong, endpoint dibiarkan terbuka
 * agar mudah dites. Di produksi, salah satu jalur di atas wajib terpenuhi.
 */

import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { auth } from '@/auth';

function readProvidedKey(req: Request): string | null {
  const apiKey = req.headers.get('x-api-key');
  if (apiKey) return apiKey;

  const header = req.headers.get('authorization');
  if (header && header.toLowerCase().startsWith('bearer ')) {
    return header.slice(7).trim();
  }
  return null;
}

function secureKeyEquals(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * True HANYA bila request membawa API key admin yang cocok dengan `ADMIN_API_KEY`.
 *
 * Berbeda dari `requireAdminAccess`, mode development **tidak** membuka akses.
 * Dipakai endpoint yang menyentuh data pribadi (mis. absensi karyawan) supaya
 * tidak ada jalur "terbuka karena dev".
 */
export function hasValidAdminApiKey(req: Request): boolean {
  const expected = process.env.ADMIN_API_KEY;
  if (!expected) return false;
  return secureKeyEquals(readProvidedKey(req), expected);
}

/**
 * Cek akses admin (sesi ATAU API key). Kembalikan `NextResponse` 401 bila
 * ditolak, atau `null` bila lolos.
 *
 * @example
 * const denied = await requireAdminAccess(req);
 * if (denied) return denied;
 */
export async function requireAdminAccess(req: Request): Promise<NextResponse | null> {
  const expected = process.env.ADMIN_API_KEY;

  // 1) Mesin: API key statis.
  if (expected && secureKeyEquals(readProvidedKey(req), expected)) return null;

  // 2) Browser: sesi NextAuth dengan role ADMIN.
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (session && role === 'ADMIN') return null;

  // 3) Mode development tanpa API key: terbuka (dengan peringatan).
  if (!expected && process.env.NODE_ENV !== 'production') {
    console.warn(
      '[auth] ADMIN_API_KEY kosong — endpoint admin terbuka (mode development). ' +
        'Set ADMIN_API_KEY atau login sebagai admin untuk mengunci endpoint ini.'
    );
    return null;
  }

  return NextResponse.json(
    { success: false, message: 'Akses ditolak: butuh login admin atau API key admin yang valid.' },
    { status: 401 }
  );
}

/** Identitas pelaku aksi untuk audit log. */
export interface Actor {
  id: string | null;
  name: string;
  role: string;
}

/**
 * Ambil pelaku dari sesi NextAuth; fallback ke "Admin API" (API key)
 * atau "System" pada mode development tanpa kredensial.
 */
export async function getActor(req?: Request): Promise<Actor> {
  const hasApiKey = Boolean(req?.headers.get('x-api-key') || req?.headers.get('authorization'));
  try {
    const session = await auth();
    const user = session?.user as { id?: string; name?: string | null; email?: string | null; role?: string } | undefined;
    if (user) {
      return {
        id: user.id ?? null,
        name: user.name || user.email || 'Admin',
        role: user.role ?? 'ADMIN',
      };
    }
  } catch {
    /* tidak ada sesi */
  }

  if (hasApiKey) return { id: null, name: 'Admin API', role: 'ADMIN' };
  return { id: null, name: 'System', role: 'SYSTEM' };
}

/** IP klien dari header proxy (untuk audit). */
export function clientIp(req: Request): string | null {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.headers.get('x-real-ip');
}
