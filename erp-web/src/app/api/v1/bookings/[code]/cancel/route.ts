import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { cancelBooking, getBookingByCode } from '@/lib/repo/booking.repo';
import { recordAudit } from '@/lib/repo/audit.repo';
import { sendWhatsAppMessage } from '@/modules/wa/wa-sender';

/**
 * POST /api/v1/bookings/:code/cancel
 * Body: { reason?: string }
 *
 * Admin membatalkan booking:
 *  - slot langsung dilepas,
 *  - booking PAID → refund tercatat di ledger (nominal negatif),
 *  - pelanggan diberi notifikasi WhatsApp.
 */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { code } = await params;

  try {
    const body = await req.json().catch(() => ({}));
    const reason = String(body?.reason ?? '').trim() || 'Dibatalkan admin';

    const before = await getBookingByCode(code);
    if (!before) {
      return NextResponse.json({ success: false, message: 'Booking tidak ditemukan.' }, { status: 404 });
    }
    if (before.status === 'CANCELLED') {
      return NextResponse.json(
        { success: false, message: 'Booking ini sudah dibatalkan sebelumnya.' },
        { status: 409 }
      );
    }

    const result = await cancelBooking(code, { reason });
    if (!result) {
      return NextResponse.json({ success: false, message: 'Booking tidak ditemukan.' }, { status: 404 });
    }

    const actor = await getActor(req);
    await recordAudit({
      action: 'BOOKING_CANCEL',
      entity: 'booking',
      entityId: result.id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: {
        bookingCode: code,
        reason,
        refunded: before.status === 'PAID',
        amount: before.totalAmount,
      },
    });

    // Notifikasi pelanggan (mode console di dev).
    await sendWhatsAppMessage(
      before.user.phone,
      `Halo ${before.user.fullName}, booking ${code} (${before.field.name}, ${before.bookingDate
        .toISOString()
        .slice(0, 10)} ${String(before.startHour).padStart(2, '0')}:00-${String(
        before.endHour
      ).padStart(2, '0')}:00) telah dibatalkan admin.\nAlasan: ${reason}.` +
        (before.status === 'PAID'
          ? `\nDana Rp ${before.totalAmount.toLocaleString('id-ID')} akan diproses sebagai refund.`
          : '')
    );

    return NextResponse.json({
      success: true,
      message:
        before.status === 'PAID'
          ? 'Booking dibatalkan dan refund dicatat di ledger.'
          : 'Booking dibatalkan, slot dilepas.',
      status: result.status,
      refunded: before.status === 'PAID',
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
