import { NextResponse } from 'next/server';
import { n8nAutomationService } from '@/modules/automation/n8n.service';
import { markBookingPaid } from '@/lib/repo/booking.repo';
import { markBookingLedgerSynced } from '@/lib/repo/finance.repo';
import { clientIp } from '@/lib/auth';
import { recordAudit } from '@/lib/repo/audit.repo';
import { sendWhatsAppMessage } from '@/modules/wa/wa-sender';

/**
 * POST /api/webhooks/xendit
 *
 * Satu-satunya jalur yang boleh mengubah status pembayaran menjadi PAID
 * (PRD v2 §5 & §11.62). Redirect sukses di browser atau pesan WhatsApp
 * BUKAN bukti pembayaran.
 *
 * Efek:
 *   payment.status   = PAID
 *   booking.status   = PAID
 *   transactions     = 1 baris BOOKING_REVENUE (idempoten)
 */
export async function POST(req: Request) {
  const callbackToken = req.headers.get('x-callback-token');
  const expectedToken = process.env.XENDIT_CALLBACK_TOKEN;

  if (expectedToken && callbackToken !== expectedToken) {
    return NextResponse.json({ success: false, message: 'Invalid callback token.' }, { status: 401 });
  }

  if (!expectedToken && process.env.NODE_ENV === 'production') {
    console.warn('[Xendit Webhook] XENDIT_CALLBACK_TOKEN belum diset — callback tidak dapat diverifikasi.');
  }

  let payload: any;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ success: false, message: 'Payload bukan JSON valid.' }, { status: 400 });
  }

  const externalId: string | undefined = payload?.external_id;
  const status: string | undefined = payload?.status;
  console.log('[Xendit Webhook]', externalId, status);

  if (!externalId) {
    return NextResponse.json(
      { success: false, message: 'external_id wajib ada.' },
      { status: 400 }
    );
  }

  try {
    if (status === 'PAID' || status === 'SETTLED') {
      const booking = await markBookingPaid(externalId, {
        paymentMethod: payload?.payment_method ?? 'QRIS',
        paidAt: payload?.paid_at ? new Date(payload.paid_at) : undefined,
        raw: payload,
      });

      if (!booking) {
        // Tetap 200 agar gateway tidak retry tanpa henti, tapi catat.
        console.warn('[Xendit Webhook] Booking tidak ditemukan:', externalId);
        return NextResponse.json({ success: true, received: true, matched: false });
      }

      await recordAudit({
        action: 'BOOKING_PAID',
        entity: 'booking',
        entityId: booking.id,
        actorName: 'Xendit Webhook',
        actorRole: 'SYSTEM',
        ip: clientIp(req),
        metadata: {
          bookingCode: booking.bookingCode,
          amount: booking.totalAmount,
          method: payload?.payment_method ?? 'QRIS',
        },
      });

      await sendWhatsAppMessage(
        booking.user.phone,
        `Pembayaran diterima ✅\n` +
          `Kode booking: ${booking.bookingCode}\n` +
          `${booking.field.name} · ${booking.bookingDate.toISOString().slice(0, 10)} · ${String(
            booking.startHour
          ).padStart(2, '0')}:00-${String(booking.endHour).padStart(2, '0')}:00\n` +
          `Total: Rp ${booking.totalAmount.toLocaleString('id-ID')}\n` +
          `Tunjukkan pesan ini saat datang.`
      );

      const sync = await n8nAutomationService.notifyBookingPaid({
        bookingCode: booking.bookingCode,
        fieldName: booking.field.name,
        bookingDate: booking.bookingDate.toISOString().slice(0, 10),
        startHour: booking.startHour,
        endHour: booking.endHour,
        customerName: booking.user.fullName,
        customerPhone: booking.user.phone,
        paymentMethod: payload?.payment_method || 'QRIS',
        totalAmount: booking.totalAmount,
        paidAt: payload?.paid_at || new Date().toISOString(),
      });

      // Baris ledger baru ditandai tersinkron bila n8n benar-benar menerima.
      if (sync.success && sync.mode === 'SENT') {
        await markBookingLedgerSynced(booking.id);
      }
    }

    return NextResponse.json({ success: true, received: true, matched: true });
  } catch (err: any) {
    console.error('[Xendit Webhook] Gagal memproses:', err);
    return NextResponse.json(
      { success: false, message: err?.message ?? 'Gagal memproses callback.' },
      { status: 500 }
    );
  }
}
