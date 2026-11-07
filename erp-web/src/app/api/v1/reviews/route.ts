import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { todayISO } from '@/lib/date';
import { isValidPhone, normalizePhone } from '@/lib/phone';
import {
  createReview,
  getApprovedReviews,
  getReviewStats,
  listReviews,
} from '@/lib/repo/review.repo';
import { recordAudit } from '@/lib/repo/audit.repo';
import { checkRateLimit, requestIp } from '@/lib/rate-limit';

/**
 * /api/v1/reviews
 *
 * GET  → daftar ulasan APPROVED + statistik nyata (publik)
 * GET  ?scope=admin&status=PENDING|APPROVED|REJECTED|ALL (admin)
 * POST → kirim ulasan baru (masuk antrean PENDING, belum tampil di situs)
 *
 * PRD v2 §4: tidak ada rating/testimoni contoh — semua dari data ini.
 */

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);

  if (searchParams.get('scope') === 'admin') {
    const denied = await requireAdminAccess(req);
    if (denied) return denied;

    const status = (searchParams.get('status') ?? 'PENDING').toUpperCase();
    const allowed = ['PENDING', 'APPROVED', 'REJECTED', 'ALL'];
    if (!allowed.includes(status)) {
      return NextResponse.json(
        { success: false, message: 'status harus PENDING, APPROVED, REJECTED, atau ALL.' },
        { status: 400 }
      );
    }

    try {
      const [rows, stats] = await Promise.all([
        listReviews(status as 'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL'),
        getReviewStats(),
      ]);
      return NextResponse.json({ success: true, reviews: rows, stats });
    } catch (err: any) {
      return NextResponse.json({ success: false, message: err.message }, { status: 500 });
    }
  }

  try {
    const [reviews, stats] = await Promise.all([getApprovedReviews(12), getReviewStats()]);
    return NextResponse.json({ success: true, reviews, stats });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const url = new URL(req.url);
  const adminScope = url.searchParams.get('scope') === 'admin';

  if (adminScope) {
    const denied = await requireAdminAccess(req);
    if (denied) return denied;
  } else {
    const limiter = await checkRateLimit(`review:${requestIp(req)}`, 5, 60 * 60 * 1000);
    if (!limiter.allowed) {
      return NextResponse.json(
        { success: false, message: `Terlalu banyak ulasan dari jaringan ini. Coba lagi dalam ${limiter.retryAfterSeconds} detik.` },
        { status: 429, headers: { 'Retry-After': String(limiter.retryAfterSeconds) } }
      );
    }
  }
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, message: 'Body JSON tidak valid.' }, { status: 400 });
    }

    // Honeypot: bot biasanya mengisi field tersembunyi.
    if (String((body as any).website ?? '').trim() !== '') {
      return NextResponse.json({ success: true, message: 'Terima kasih.' }, { status: 201 });
    }

    const nama = String((body as any).nama ?? '').trim();
    const komentar = String((body as any).komentar ?? '').trim();
    const rating = Number((body as any).rating);
    const teleponRaw = String((body as any).telepon ?? '').trim();
    const bookingCode = String((body as any).bookingCode ?? '').trim();

    if (nama.length < 2 || nama.length > 60) {
      return NextResponse.json(
        { success: false, message: 'Nama harus 2–60 karakter.' },
        { status: 400 }
      );
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json(
        { success: false, message: 'Rating harus 1 sampai 5.' },
        { status: 400 }
      );
    }
    if (komentar.length < 10 || komentar.length > 600) {
      return NextResponse.json(
        { success: false, message: 'Ulasan harus 10–600 karakter.' },
        { status: 400 }
      );
    }
    if (teleponRaw && !isValidPhone(teleponRaw)) {
      return NextResponse.json(
        { success: false, message: 'Nomor WhatsApp tidak valid. Contoh: 081234567890.' },
        { status: 400 }
      );
    }

    const row = await createReview({
      nama,
      rating,
      komentar,
      telepon: teleponRaw ? normalizePhone(teleponRaw) : undefined,
      bookingCode: bookingCode || undefined,
      source: adminScope ? 'ADMIN' : 'WEB',
      status: adminScope ? 'APPROVED' : 'PENDING',
    });

    const actor = adminScope ? await getActor(req) : null;
    await recordAudit({
      action: adminScope ? 'REVIEW_CREATE_ADMIN' : 'REVIEW_SUBMIT',
      entity: 'review',
      entityId: row.id,
      actorId: actor?.id,
      actorName: actor?.name ?? nama,
      actorRole: actor?.role ?? 'CUSTOMER',
      ip: clientIp(req),
      metadata: { rating, tanggal: todayISO(), verified: Boolean(bookingCode) },
    });

    return NextResponse.json(
      {
        success: true,
        message: adminScope
          ? 'Ulasan ditambahkan admin dan langsung tampil di halaman publik.'
          : 'Terima kasih! Ulasan Anda sudah dikirim dan akan dikelola admin sebelum tampil.',
        review: { id: row.id, status: row.status },
      },
      { status: 201 }
    );
  } catch (err: any) {
    if (err?.code === 'P2002') {
      return NextResponse.json(
        { success: false, message: 'Booking ini sudah pernah diulas.' },
        { status: 409 }
      );
    }
    const message = err?.message ?? 'Gagal mengirim ulasan.';
    const status = message.includes('Kode booking') ? 409 : 500;
    return NextResponse.json({ success: false, message }, { status });
  }
}
