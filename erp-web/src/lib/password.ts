/**
 * Hash & verifikasi password Admin/Karyawan.
 *
 * Memakai `scrypt` bawaan Node sehingga tidak menambah dependency baru.
 * Format tersimpan: `scrypt$<salt-hex>$<hash-hex>`.
 */

import crypto from 'node:crypto';

const KEY_LENGTH = 64;
const SALT_BYTES = 16;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(SALT_BYTES).toString('hex');
  const hash = crypto.scryptSync(password, salt, KEY_LENGTH).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string | null | undefined): boolean {
  if (!password || !stored) return false;

  const [scheme, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;

  try {
    const expected = Buffer.from(hash, 'hex');
    const derived = crypto.scryptSync(password, salt, KEY_LENGTH);
    return expected.length === derived.length && crypto.timingSafeEqual(expected, derived);
  } catch {
    return false;
  }
}
