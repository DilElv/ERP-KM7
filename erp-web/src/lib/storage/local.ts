/**
 * Penyimpanan berkas di disk lokal (mode development / server dengan disk tetap).
 *
 * Berkas TIDAK disimpan di folder `public/` karena Next.js tidak menyajikan
 * berkas yang ditambahkan ke `public/` setelah proses build. Berkas disajikan
 * lewat route handler `GET /api/v1/uploads/[...path]`.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const UPLOAD_ROOT = path.join(process.cwd(), 'var', 'uploads');

const SAFE_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/** Cegah path traversal (mis. `../`). */
export function isSafeSegment(segment: string): boolean {
  return SAFE_SEGMENT.test(segment) && segment !== '.' && segment !== '..';
}

/** Simpan berkas ke disk lokal, kembalikan URL publiknya. */
export async function saveToLocalDisk(
  subdir: string,
  filename: string,
  data: Buffer
): Promise<string> {
  if (!isSafeSegment(subdir) || !isSafeSegment(filename)) {
    throw new Error('Nama berkas tidak valid.');
  }
  const dir = path.join(UPLOAD_ROOT, subdir);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, filename), data);
  return `/api/v1/uploads/${subdir}/${filename}`;
}

/** Baca berkas dari disk lokal. `null` bila tidak ada / nama tidak valid. */
export async function readFromLocalDisk(
  subdir: string,
  filename: string
): Promise<Buffer | null> {
  if (!isSafeSegment(subdir) || !isSafeSegment(filename)) return null;
  const full = path.join(UPLOAD_ROOT, subdir, filename);
  if (!full.startsWith(UPLOAD_ROOT)) return null;
  try {
    return await readFile(full);
  } catch {
    return null;
  }
}
