/**
 * Lapisan penyimpanan berkas (unggahan gambar).
 *
 * Provider dipilih lewat `STORAGE_PROVIDER`:
 *   - `local`      → disk lokal `var/uploads` (default, mode development)
 *   - `cloudinary` → Cloudinary (produksi tanpa disk permanen)
 *
 * Modul ini SERVER-ONLY.
 */

import { saveToLocalDisk } from '@/lib/storage/local';
import { cloudinaryFromEnv, uploadToCloudinary } from '@/lib/storage/cloudinary';
import { randomUUID } from 'node:crypto';

export type StorageProvider = 'local' | 'cloudinary';

/** Provider yang benar-benar dipakai (cloudinary hanya bila kredensial lengkap). */
export function currentStorageProvider(): StorageProvider {
  const requested = (process.env.STORAGE_PROVIDER ?? 'local').toLowerCase();
  if (requested === 'cloudinary' && cloudinaryFromEnv()) return 'cloudinary';
  return 'local';
}

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/** MIME gambar yang diterima. */
export const ALLOWED_IMAGE_MIMES = Object.keys(EXT_BY_MIME);

/** Batas ukuran unggahan (5 MB). */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

/** Validasi signature berkas; MIME dari browser tidak boleh dipercaya sendiri. */
export function hasValidImageSignature(data: Buffer, mime: string): boolean {
  if (mime === 'image/jpeg') {
    return data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
  }
  if (mime === 'image/png') {
    return (
      data.length >= 8 &&
      data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    );
  }
  if (mime === 'image/webp') {
    return (
      data.length >= 12 &&
      data.subarray(0, 4).toString('ascii') === 'RIFF' &&
      data.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

/** Nama berkas acak + aman (ekstensi ditentukan dari MIME, bukan dari user). */
export function buildFileName(mime: string): string {
  const ext = EXT_BY_MIME[mime] ?? 'bin';
  return `${randomUUID()}.${ext}`;
}

/** Simpan gambar, kembalikan URL publiknya. */
export async function storeImage(
  data: Buffer,
  mime: string,
  subdir = 'selfies'
): Promise<string> {
  if (currentStorageProvider() === 'cloudinary') {
    const cfg = cloudinaryFromEnv()!;
    return uploadToCloudinary(cfg, data, buildFileName(mime), mime, subdir);
  }
  return saveToLocalDisk(subdir, buildFileName(mime), data);
}
