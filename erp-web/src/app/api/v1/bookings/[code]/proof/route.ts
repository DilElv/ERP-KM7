import { currentStorageProvider } from '@/lib/storage';
import { readFromLocalDisk } from '@/lib/storage/local';
import { prisma } from '@/lib/prisma';
import { normalizePhone } from '@/lib/otp';

export const runtime = 'nodejs';

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

/**
 * GET /api/v1/bookings/:code/proof?phone=&file=
 * Menyajikan bukti transfer pelanggan (hanya provider local).
 */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  if (currentStorageProvider() !== 'local') {
    return new Response('Not found', { status: 404 });
  }
  const { code } = await params;
  const { searchParams } = new URL(req.url);
  const phone = normalizePhone(searchParams.get('phone') ?? '');
  const file = searchParams.get('file') ?? '';
  if (!phone || !/^[a-z0-9._-]+$/i.test(file)) {
    return new Response('Forbidden', { status: 403 });
  }

  const booking = await prisma.booking.findUnique({
    where: { bookingCode: code },
    include: {
      user: { select: { phone: true } },
      installments: { select: { proofUrl: true } },
    },
  });
  if (!booking || normalizePhone(booking.user.phone) !== phone) {
    return new Response('Forbidden', { status: 403 });
  }

  const expected = `/api/v1/uploads/payments/${file}`;
  const ownsProof = booking.installments.some((row) => row.proofUrl === expected);
  if (!ownsProof) return new Response('Forbidden', { status: 403 });

  const data = await readFromLocalDisk('payments', file);
  if (!data) return new Response('Not found', { status: 404 });

  const ext = file.split('.').pop()?.toLowerCase() ?? '';
  return new Response(new Uint8Array(data), {
    status: 200,
    headers: {
      'Content-Type': MIME_BY_EXT[ext] ?? 'application/octet-stream',
      'Cache-Control': 'private, no-store',
    },
  });
}
