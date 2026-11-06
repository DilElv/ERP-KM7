/**
 * Enkripsi API key AI di database (AES-256-GCM).
 *
 * Master key diambil dari `AI_KEY_ENCRYPTION_SECRET`. Bila belum diisi,
 * fallback ke `AUTH_SECRET` agar instalasi lama tetap bisa menyimpan key,
 * tetapi produksi sebaiknya memakai secret khusus 32 byte.
 */

import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';

const VERSION = 'v1';

let warnedFallback = false;

function masterKey(): Buffer {
  const secret =
    process.env.AI_KEY_ENCRYPTION_SECRET?.trim() ||
    process.env.AUTH_SECRET?.trim();

  if (!secret) {
    throw new Error(
      'AI_KEY_ENCRYPTION_SECRET belum diatur. Tambahkan secret 32 byte di .env sebelum menyimpan API key.'
    );
  }

  if (!process.env.AI_KEY_ENCRYPTION_SECRET?.trim() && !warnedFallback) {
    warnedFallback = true;
    console.warn(
      '[ai-crypto] AI_KEY_ENCRYPTION_SECRET kosong; memakai AUTH_SECRET sebagai master key. ' +
        'Sebaiknya isi AI_KEY_ENCRYPTION_SECRET khusus.'
    );
  }

  if (/^[0-9a-f]{64}$/i.test(secret)) {
    return Buffer.from(secret, 'hex');
  }

  try {
    const decoded = Buffer.from(secret, 'base64');
    if (decoded.length === 32) return decoded;
  } catch {
    /* bukan base64, lanjut derivasi */
  }

  return createHash('sha256').update(secret).digest();
}

/** Enkripsi teks menjadi format `v1.iv.tag.ciphertext` (base64). */
export function encryptSecret(plainText: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', masterKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return [VERSION, iv.toString('base64'), tag.toString('base64'), ciphertext.toString('base64')].join(
    '.'
  );
}

/** Dekripsi payload dari `encryptSecret`. */
export function decryptSecret(payload: string): string {
  const parts = payload.split('.');
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new Error('Format API key terenkripsi tidak dikenali.');
  }

  const iv = Buffer.from(parts[1], 'base64');
  const tag = Buffer.from(parts[2], 'base64');
  const ciphertext = Buffer.from(parts[3], 'base64');

  const decipher = createDecipheriv('aes-256-gcm', masterKey(), iv);
  decipher.setAuthTag(tag);

  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

/** Empat karakter terakhir untuk ditampilkan di UI. */
export function keyLast4(secret: string): string {
  return secret.slice(-4);
}

/** Bentuk aman untuk ditampilkan, mis. `••••••••1a2b`. */
export function maskApiKey(last4: string): string {
  return `••••••••${last4}`;
}

/** Cek apakah secret enkripsi tersedia tanpa membocorkan nilainya. */
export function isEncryptionConfigured(): boolean {
  return Boolean(
    process.env.AI_KEY_ENCRYPTION_SECRET?.trim() || process.env.AUTH_SECRET?.trim()
  );
}
