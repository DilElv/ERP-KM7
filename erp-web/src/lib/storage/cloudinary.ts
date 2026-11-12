/**
 * Adapter Cloudinary (untuk produksi / hosting tanpa disk permanen seperti Vercel).
 *
 * Aktif bila `STORAGE_PROVIDER="cloudinary"` DAN ketiga kredensial di bawah terisi:
 *   CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET
 */

import { createHash } from 'node:crypto';

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  folder: string;
}

/** Ambil konfigurasi Cloudinary dari environment. `null` bila belum lengkap. */
export function cloudinaryFromEnv(): CloudinaryConfig | null {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) return null;
  return {
    cloudName,
    apiKey,
    apiSecret,
    folder: process.env.CLOUDINARY_FOLDER || 'km7',
  };
}

/**
 * Unggah gambar ke Cloudinary dengan *signed upload*.
 * Mengembalikan URL `https://` gambar.
 */
export async function uploadToCloudinary(
  cfg: CloudinaryConfig,
  data: Buffer,
  filename: string,
  mime: string,
  subdir = 'selfies',
  resourceType: 'image' | 'video' = 'image'
): Promise<string> {
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = `${cfg.folder}/${subdir}`;

  // Parameter yang ikut ditandatangani HARUS diurutkan alfabetis.
  const signature = createHash('sha1')
    .update(`folder=${folder}&timestamp=${timestamp}${cfg.apiSecret}`)
    .digest('hex');

  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(data)], { type: mime }), filename);
  form.append('api_key', cfg.apiKey);
  form.append('timestamp', String(timestamp));
  form.append('folder', folder);
  form.append('signature', signature);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cfg.cloudName}/${resourceType}/upload`, {
    method: 'POST',
    body: form,
  });

  if (!res.ok) {
    throw new Error(`Cloudinary upload gagal (${res.status}): ${await res.text()}`);
  }

  const json = (await res.json()) as { secure_url?: string };
  if (!json.secure_url) throw new Error('Cloudinary tidak mengembalikan secure_url.');
  return json.secure_url;
}
