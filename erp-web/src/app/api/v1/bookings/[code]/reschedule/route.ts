import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { todayISO } from '@/lib/date';
import { getBookingByCode, rescheduleBooking } from '@/lib/repo/booking.repo';
import { recordAudit } from '@/lib/repo/audit.repo';
import { pricingService } from '@/modules/pricing/pricing';
import { getHolidayDateSet } from '@/lib/repo/holiday.repo';
import { OPENING_HOUR, CLOSING_HOUR } from '@/lib/mock-data';
import { sendWhatsAppMessage } from '@/modules/wa/wa-sender';

const pad = (h: number) => String(h).padStart(2, '0');
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * POST /api/v1/bookings/:code/reschedule
 * Body: { date: 'YYYY-MM-DD', startHour: number, endHour: number }
 *
 * Admin memindahkan jadwal. Slot lama dilepas dan slot baru diklaim dalam
 * satu transaksi. Bila booking sudah PAID dan total berubah, selisih dicatat
 * sebagai `BOOKING_ADJUSTMENT` di ledger.
 */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { code } = await params;

  try {
    const body = await req.json().catch(() => ({}));
    const date = String(body?.date ?? '').trim();
    const startHour = Number(body?.startHour);
    const endHour = Number(body?.endHour);

    if (!DATE_RE.test(date)) {
      return NextResponse.json(
        { success: false, message: 'Tanggal baru harus berformat YYYY-MM-DD.' },
        { status: 400 }
      );
    }
    if (!Number.isInteger(startHour) || !Number.isInteger(endHour)) {
      return NextResponse.json(
        { success: false, message: 'Jam mulai dan selesai wajib berupa angka bulat.' },
        { status: 400 }
      );
    }
    if (startHour < OPENING_HOUR || endHour > CLOSING_HOUR) {
      return NextResponse.json(
        {
          success: false,
          message: `Jam operasional ${pad(OPENING_HOUR)}:00–${pad(CLOSING_HOUR)}:00.`,
        },
        { status: 400 }
      );
    }
    if (endHour <= startHour) {
      return NextResponse.json(
        { success: false, message: 'Jam selesai harus lebih besar dari jam mulai.' },
        { status: 400 }
      );
    }
    if (endHour - startHour > 6) {
      return NextResponse.json(
        { success: false, message: 'Durasi maksimal 6 jam per booking.' },
        { status: 400 }
      );
    }
    if (date < todayISO()) {
      return NextResponse.json(
        { success: false, message: 'Tanggal baru tidak boleh tanggal lampau.' },
        { status: 400 }
      );
    }

    const before = await getBookingByCode(code);
    if (!before) {
      return NextResponse.json({ success: false, message: 'Booking tidak ditemukan.' }, { status: 404 });
    }

    const hours = Array.from({ length: endHour - startHour }, (_, i) => startHour + i);
    const holidays = await getHolidayDateSet();
    const totalAmount = pricingService.calculateBookingTotal(date, hours, holidays);

    // Booking lunas hanya boleh dipindah tanpa mengubah nilai transaksi.
    // Bila tarif berbeda, jalur yang benar: batalkan (refund) → booking baru.
    if (before.status === 'PAID' && totalAmount !== before.totalAmount) {
      return NextResponse.json(
        {
          success: false,
          message:
            'Jadwal baru mengubah total biaya. Batalkan booking ini (refund otomatis) lalu buat booking baru untuk jadwal tersebut.',
        },
        { status: 409 }
      );
    }

    const updated = await rescheduleBooking(code, {
      date,
      startHour,
      endHour,
      totalAmount,
      hourlyPrice: (hour) => pricingService.hourlyRate(date, hour, holidays),
    });

    if (!updated) {
      return NextResponse.json({ success: false, message: 'Booking tidak ditemukan.' }, { status: 404 });
    }

    const actor = await getActor(req);
    await recordAudit({
      action: 'BOOKING_RESCHEDULE',
      entity: 'booking',
      entityId: updated.id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: {
        bookingCode: code,
        from: `${before.bookingDate.toISOString().slice(0, 10)} ${pad(before.startHour)}:00-${pad(before.endHour)}:00`,
        to: `${date} ${pad(startHour)}:00-${pad(endHour)}:00`,
        totalBefore: before.totalAmount,
        totalAfter: totalAmount,
      },
    });

    await sendWhatsAppMessage(
      before.user.phone,
      `Halo ${before.user.fullName}, jadwal booking ${code} dipindahkan ke ${date} ${pad(
        startHour
      )}:00-${pad(endHour)}:00 (${before.field.name}).\nTotal: Rp ${totalAmount.toLocaleString(
        'id-ID'
      )}.`
    );

    return NextResponse.json({
      success: true,
      message: 'Jadwal booking berhasil dipindahkan.',
      booking: {
        bookingCode: updated.bookingCode,
        date,
        startHour: updated.startHour,
        endHour: updated.endHour,
        totalAmount: updated.totalAmount,
        status: updated.status,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 409 });
  }
}
