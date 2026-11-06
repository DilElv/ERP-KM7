import { NextResponse } from 'next/server';
import { bookingService } from '@/modules/booking/booking.service';
import { releaseExpiredHolds, listBookingsByDate } from '@/lib/repo/booking.repo';
import { requireAdminAccess } from '@/lib/auth';
import { nowWibHourMinute, todayISO } from '@/lib/date';
import { validateBookingRequest, type BookingRequestRaw } from '@/lib/validation/booking';
import { checkRateLimit, requestIp } from '@/lib/rate-limit';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const field = (searchParams.get('field') as 'A' | 'B') || 'A';
  // todayISO() memakai WIB. Kalau pakai toISOString() (UTC), antara jam
  // 00:00-06:59 WIB tanggalnya bisa melenceng ke H-1.
  const date = searchParams.get('date') || todayISO();

  // Panel admin: daftar booking tanggal tersebut (memuat nama & nomor).
  if (searchParams.get('scope') === 'admin') {
    const denied = await requireAdminAccess(req);
    if (denied) return denied;

    try {
      await releaseExpiredHolds();
      const bookings = await listBookingsByDate(date);
      return NextResponse.json({ success: true, date, bookings });
    } catch (err: any) {
      return NextResponse.json({ success: false, message: err.message }, { status: 500 });
    }
  }

  try {
    const slots = await bookingService.getAvailability(field, date);
    return NextResponse.json({ success: true, field, date, slots });
  } catch (err: any) {
    console.error('[bookings] gagal membuat booking:', err);
    return NextResponse.json(
      { success: false, message: 'Gagal memproses booking. Silakan coba lagi atau hubungi admin.' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const limiter = await checkRateLimit(`booking:${requestIp(req)}`, 12, 10 * 60 * 1000);
  if (!limiter.allowed) {
    return NextResponse.json(
      { success: false, message: `Terlalu banyak percobaan booking. Coba lagi dalam ${limiter.retryAfterSeconds} detik.` },
      { status: 429, headers: { 'Retry-After': String(limiter.retryAfterSeconds) } }
    );
  }
  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { success: false, message: 'Isi permintaan bukan JSON yang valid.' },
        { status: 400 }
      );
    }

    // Aturan validasi dipakai bersama form di landing page (lihat
    // `src/lib/validation/booking.ts`) supaya pesan error pelanggan konsisten.
    const validation = validateBookingRequest(body as BookingRequestRaw, {
      nowHour: nowWibHourMinute().hour,
    });

    if (!validation.ok) {
      return NextResponse.json({ success: false, message: validation.message }, { status: 400 });
    }

    // Endpoint ini terbuka untuk publik: sumber booking selalu dianggap WEB
    // agar tidak ada yang bisa mengaku sebagai input admin.
    const result = await bookingService.createBooking({
      ...validation.data,
      bookingSource: 'WEB',
    });

    if (!result.success) {
      return NextResponse.json({ success: false, message: result.message }, { status: 409 });
    }

    return NextResponse.json(result, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
