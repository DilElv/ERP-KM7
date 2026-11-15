import { currentStorageProvider } from '@/lib/storage';
import { readFromLocalDisk } from '@/lib/storage/local';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { cmsAssetIsPublished } from '@/lib/cms/repo';

export const runtime = 'nodejs';

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  ico: 'image/x-icon',
  svg: 'image/svg+xml',
  mp4: 'video/mp4',
  webm: 'video/webm',
};

const publicHeaders = (mime: string) => ({
  'Content-Type': mime,
  'Cache-Control': 'public, max-age=31536000, immutable',
  'Accept-Ranges': 'bytes',
});

/** Sajikan byte range agar video bisa diputar/di-seek tanpa mengunduh seluruh file. */
function rangedResponse(data: Buffer, mime: string, range: string | null): Response {
  if (!range) {
    return new Response(new Uint8Array(data), {
      status: 200,
      headers: { ...publicHeaders(mime), 'Content-Length': String(data.length) },
    });
  }
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match) return new Response('Range not satisfiable', { status: 416 });
  const start = match[1] ? Number(match[1]) : 0;
  const end = match[2] ? Number(match[2]) : data.length - 1;
  if (!Number.isInteger(start) || !Number.isInteger(end) || start > end || start >= data.length) {
    return new Response('Range not satisfiable', { status: 416, headers: { 'Content-Range': `bytes */${data.length}` } });
  }
  const safeEnd = Math.min(end, data.length - 1);
  const chunk = data.subarray(start, safeEnd + 1);
  return new Response(new Uint8Array(chunk), {
    status: 206,
    headers: {
      ...publicHeaders(mime),
      'Content-Length': String(chunk.length),
      'Content-Range': `bytes ${start}-${safeEnd}/${data.length}`,
    },
  });
}

/**
 * GET /api/v1/uploads/[...path]
 * Menyajikan berkas hasil unggahan (hanya saat provider = `local`).
 */
export async function GET(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await ctx.params;
  if (segments.length !== 2) {
    return new Response('Not found', { status: 404 });
  }

  const [subdir, filename] = segments;
  const url = `/api/v1/uploads/${subdir}/${filename}`;

  // Bukti perubahan shift selalu disimpan lokal dan privat, bahkan ketika
  // provider unggahan lain memakai Cloudinary (yang URL-nya publik).
  const privateShiftEvidence = subdir === 'shift-evidence';
  if (currentStorageProvider() !== 'local' && !privateShiftEvidence) {
    return new Response('Not found', { status: 404 });
  }

  // Logo/hero/background yang dipilih CMS perlu bisa dibaca pengunjung tanpa
  // sesi. Asset hanya publik apabila URL-nya memang sedang dipakai setting
  // landing, bukan seluruh folder unggahan.
  const publicLandingAsset =
    (subdir === 'landing' || subdir === 'branding') && (await cmsAssetIsPublished(url));

  const session = await auth();
  if (!session?.user?.id && !publicLandingAsset) return new Response('Unauthorized', { status: 401 });

  if (publicLandingAsset) {
    const data = await readFromLocalDisk(subdir, filename);
    if (!data) return new Response('Not found', { status: 404 });
    const ext = filename.split('.').pop()?.toLowerCase() ?? '';
    return rangedResponse(data, MIME_BY_EXT[ext] ?? 'application/octet-stream', req.headers.get('range'));
  }

  // Dari titik ini hanya jalur private yang tersisa.
  if (!session?.user?.id) return new Response('Unauthorized', { status: 401 });
  const role = (session.user as { role?: string }).role;

  // Admin boleh melihat bukti operasional. Karyawan hanya foto absensinya sendiri
  // dan screenshot perubahan shift miliknya sendiri.
  if (role !== 'ADMIN') {
    if (privateShiftEvidence) {
      const ownEvidence = await prisma.shiftChangeEvidence.findFirst({
        where: { employee: { userId: session.user.id }, screenshotUrl: url },
        select: { id: true },
      });
      if (!ownEvidence) return new Response('Forbidden', { status: 403 });
    } else {
      const ownPhoto = await prisma.attendance.findFirst({
        where: {
          employee: { userId: session.user.id },
          OR: [{ clockInPhotoUrl: url }, { clockOutPhotoUrl: url }],
        },
        select: { id: true },
      });
      if (!ownPhoto) return new Response('Forbidden', { status: 403 });
    }
  }

  const data = await readFromLocalDisk(subdir, filename);
  if (!data) {
    return new Response('Not found', { status: 404 });
  }

  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  return new Response(new Uint8Array(data), {
    status: 200,
    headers: {
      'Content-Type': MIME_BY_EXT[ext] ?? 'application/octet-stream',
      'Cache-Control': 'private, no-store',
    },
  });
}
