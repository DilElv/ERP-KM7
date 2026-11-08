/**
 * TOTP (RFC 6238) tanpa dependensi eksternal + kode cadangan.
 * Dipakai untuk 2FA admin. Secret disimpan terenkripsi di database.
 */

import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

export function base32Decode(input: string): Buffer {
  const cleaned = input.replace(/=+$/g, '').replace(/\s+/g, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of cleaned) {
    const index = ALPHABET.indexOf(char);
    if (index < 0) continue;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

function generateCode(secret: string, counter: number): string {
  const key = base32Decode(secret);
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac('sha1', key).update(buffer).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

export function currentTotp(secret: string, at = Date.now()): string {
  return generateCode(secret, Math.floor(at / 30_000));
}

/** Verifikasi kode 6 digit dengan toleransi ±1 langkah waktu (30 detik). */
export function verifyTotp(secret: string, token: string, at = Date.now()): boolean {
  const normalized = String(token ?? '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) return false;
  const counter = Math.floor(at / 30_000);
  for (let window = -1; window <= 1; window++) {
    const expected = generateCode(secret, counter + window);
    if (timingSafeEqual(Buffer.from(expected), Buffer.from(normalized))) return true;
  }
  return false;
}

export function buildOtpauthUrl(secret: string, account: string): string {
  const issuer = 'KM7 ERP';
  return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

const hashBackupCode = (code: string) =>
  createHash('sha256').update(code.replace(/[^A-Z0-9]/gi, '').toUpperCase()).digest('hex');

/** Sepuluh kode cadangan sekali pakai. */
export function generateBackupCodes(count = 10): string[] {
  const codes: string[] = [];
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let i = 0; i < count; i++) {
    let code = '';
    const bytes = randomBytes(8);
    for (let j = 0; j < 8; j++) code += chars[bytes[j] % chars.length];
    codes.push(`${code.slice(0, 4)}-${code.slice(4)}`);
  }
  return codes;
}

export function hashBackupCodes(codes: string[]): string {
  return JSON.stringify(codes.map(hashBackupCode));
}

/** Kembalikan sisa hash bila kode cadangan valid; `null` bila tidak. */
export function consumeBackupCode(stored: string | null, input: string): string | null {
  if (!stored) return null;
  let list: string[] = [];
  try {
    list = JSON.parse(stored);
  } catch {
    return null;
  }
  const hash = hashBackupCode(input);
  if (!list.includes(hash)) return null;
  return JSON.stringify(list.filter((item) => item !== hash));
}
