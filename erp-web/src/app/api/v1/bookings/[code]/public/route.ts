import { NextResponse } from 'next/server';
import { getPublicBooking, submitCustomerProof } from '@/lib/repo/customer-booking.repo';
import { checkRateLimit, requestIp } from '@/lib/rate-limit';
import {
  ALLOWED_IMAGE_MIMES,
  hasValidImageSignature,
  MAX_UPLOAD_BYTES,
  storeImage,
} from '@/lib/storage';

export const runtime = 'nodejs';

/**
 * GET /api/v1/bookings/:code/public?phone=08xxxx
 * Rincian DP/pelunasan untuk pelanggan. Nomor WhatsApp wajib cocok.
 */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const { searchParams } = new URL(req.url);
  const phone = searchParams.get('phone') ?? '';
  if (!phone) {
    return NextResponse.json(
      { success: false, message: 'Nomor WhatsApp pemesan wajib diisi.' },
      { status: 400 }
    );
  }

  const limit = await checkRateLimit(`public-booking:${requestIp(req)}:${code}`, 30, 10 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { success: false, message: `Terlalu banyak percobaan. Coba lagi dalam ${limit.retryAfterSeconds} detik.` },
      { status: 429 }
    );
  }

  try {
    const booking = await getPublicBooking(code, phone);
    if (!booking) {
      return NextResponse.json(
        { success: false, message: 'Kode booking dan nomor WhatsApp tidak cocok.' },
        { status: 404 }
      );
    }
    return NextResponse.json({ success: true, booking });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

/**
 * POST /api/v1/bookings/:code/public (multipart/form-data)
 * field: phone, kind (DP|SETTLEMENT), note?, file?
 * Pelanggan dapat mengunggah bukti transfer sendiri; verifikasi tetap oleh admin.
 */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;

  const limit = await checkRateLimit(`public-proof:${requestIp(req)}:${code}`, 10, 30 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { success: false, message: `Terlalu banyak unggahan. Coba lagi dalam ${limit.retryAfterSeconds} detik.` },
      { status: 429 }
    );
  }

  try {
    const form = await req.formData();
    const phone = String(form.get('phone') ?? '').trim();
    const kind = String(form.get('kind') ?? 'DP').toUpperCase() === 'SETTLEMENT' ? 'SETTLEMENT' : 'DP';
    const note = String(form.get('note') ?? '');
    const file = form.get('file');

    if (!phone) {
      return NextResponse.json({ success: false, message: 'Nomor WhatsApp wajib diisi.' }, { status: 400 });
    }

    // Validasi kepemilikan sebelum menyimpan file agar endpoint tidak dapat
    // dipakai sebagai penyimpanan gambar anonim.
    const booking = await getPublicBooking(code, phone);
    if (!booking) {
      return NextResponse.json(
        { success: false, message: 'Kode booking dan nomor WhatsApp tidak cocok.' },
        { status: 404 }
      );
    }
    if (!file || typeof file === 'string') {
      return NextResponse.json({ success: false, message: 'Berkas bukti transfer wajib diunggah.' }, { status: 400 });
    }
    const mime = file.type;
    if (!ALLOWED_IMAGE_MIMES.includes(mime)) {
      return NextResponse.json({ success: false, message: 'Bukti harus berupa gambar JPG, PNG, atau WEBP.' }, { status: 400 });
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json({ success: false, message: 'Ukuran gambar maksimal 5 MB.' }, { status: 400 });
    }
    const data = Buffer.from(await file.arrayBuffer());
    if (!hasValidImageSignature(data, mime)) {
      return NextResponse.json({ success: false, message: 'Isi berkas tidak sesuai format gambar.' }, { status: 400 });
    }

    const proofUrl = await storeImage(data, mime, 'payments');
    const installment = await submitCustomerProof({
      bookingCode: code,
      phone,
      kind,
      proofUrl,
      note,
    });
    return NextResponse.json({
      success: true,
      installment: { id: installment.id, kind: installment.kind, status: installment.status },
      message:
        'Bukti transfer diterima dan masuk antrean verifikasi admin. Anda akan menerima notifikasi WhatsApp setelah diperiksa.',
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 400 });
  }
}
