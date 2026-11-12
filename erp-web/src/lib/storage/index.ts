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

/** Batas ukuran unggahan gambar (5 MB). */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

const VIDEO_EXT_BY_MIME: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
};

/** MIME video CMS yang diterima. */
export const ALLOWED_VIDEO_MIMES = Object.keys(VIDEO_EXT_BY_MIME);

/** Batas video terpisah; tidak menaikkan batas gambar 5 MB. */
export const MAX_VIDEO_BYTES = 20 * 1024 * 1024;

/** Favicon lebih kecil dan memiliki format tambahan yang tervalidasi. */
export const MAX_FAVICON_BYTES = 512 * 1024;
export const FAVICON_MIMES = ['image/x-icon', 'image/vnd.microsoft.icon', 'image/png', 'image/svg+xml'] as const;
const FAVICON_EXT: Record<string, string> = {
  'image/x-icon': 'ico',
  'image/vnd.microsoft.icon': 'ico',
  'image/png': 'png',
  'image/svg+xml': 'svg',
};

/** Validasi signature favicon; SVG dibatasi agar tidak membawa script/embed. */
export function hasValidFavicon(data: Buffer, mime: string): boolean {
  if (mime === 'image/png') return hasValidImageSignature(data, 'image/png');
  if (mime === 'image/x-icon' || mime === 'image/vnd.microsoft.icon') {
    return data.length >= 6 && data[0] === 0 && data[1] === 0 && data[2] === 1 && data[3] === 0;
  }
  if (mime === 'image/svg+xml') {
    if (data.length === 0 || data.length > MAX_FAVICON_BYTES) return false;
    const svg = data.toString('utf8').replace(/^\uFEFF/, '').trim();
    if (!/^(?:<\?xml[^>]*>\s*)?<svg[\s>]/i.test(svg)) return false;
    return !/<(?:script|foreignObject|iframe|object|embed|image)\b/i.test(svg)
      && !/\son[a-z]+\s*=/i.test(svg)
      && !/(?:javascript|data):/i.test(svg)
      && !/<!DOCTYPE|<!ENTITY/i.test(svg)
      && !/href\s*=\s*["']\s*(?:https?:)?\/\//i.test(svg);
  }
  return false;
}

/** Simpan favicon ke storage existing; ekstensi ditentukan dari MIME tervalidasi. */
export async function storeFavicon(data: Buffer, mime: string): Promise<string> {
  const ext = FAVICON_EXT[mime];
  if (!ext) throw new Error('Format favicon tidak didukung.');
  const filename = `favicon-${randomUUID()}.${ext}`;
  if (currentStorageProvider() === 'cloudinary') {
    const cfg = cloudinaryFromEnv()!;
    return uploadToCloudinary(cfg, data, filename, mime, 'branding');
  }
  return saveToLocalDisk('branding', filename, data);
}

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

/** Validasi signature video; MIME dari browser tidak boleh dipercaya sendiri. */
export function hasValidVideoSignature(data: Buffer, mime: string): boolean {
  if (mime === 'video/mp4') {
    return data.length >= 12 && data.subarray(4, 8).toString('ascii') === 'ftyp';
  }
  if (mime === 'video/webm') {
    return (
      data.length >= 4 &&
      data[0] === 0x1a &&
      data[1] === 0x45 &&
      data[2] === 0xdf &&
      data[3] === 0xa3
    );
  }
  return false;
}

/** Nama berkas video acak + aman (ekstensi dari MIME, bukan dari user). */
export function buildVideoFileName(mime: string): string {
  const ext = VIDEO_EXT_BY_MIME[mime] ?? 'bin';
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

/** Simpan video CMS, kembalikan URL publiknya. */
export async function storeVideo(
  data: Buffer,
  mime: string,
  subdir = 'landing'
): Promise<string> {
  if (currentStorageProvider() === 'cloudinary') {
    const cfg = cloudinaryFromEnv()!;
    return uploadToCloudinary(cfg, data, buildVideoFileName(mime), mime, subdir, 'video');
  }
  return saveToLocalDisk(subdir, buildVideoFileName(mime), data);
}
