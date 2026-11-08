import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { getBookingByCode, markBookingPaid, releaseExpiredHolds } from '@/lib/repo/booking.repo';
import { recordAudit } from '@/lib/repo/audit.repo';
import { n8nAutomationService } from '@/modules/automation/n8n.service';
import { markBookingLedgerSynced } from '@/lib/repo/finance.repo';
import { sendWhatsAppMessage } from '@/modules/wa/wa-sender';
import { getInstallments, verifyInstallment } from '@/lib/repo/booking-installment.repo';

/**
 * POST /api/v1/bookings/:code/confirm-payment
 * Konfirmasi pembayaran manual oleh admin (tunai/transfer/QRIS statis).
 * Body: { paymentMethod, proofUrl?, note? }
 */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { code } = await params;
  try {
    const body = await req.json().catch(() => ({}));
    const paymentMethod = String(body.paymentMethod ?? '').trim().slice(0, 60);
    const proofUrl = body.proofUrl ? String(body.proofUrl).slice(0, 500) : undefined;
    const note = body.note ? String(body.note).trim().slice(0, 500) : undefined;

    if (proofUrl && !/^(https?:\/\/|\/)/i.test(proofUrl)) {
      return NextResponse.json(
        { success: false, message: 'URL bukti pembayaran tidak valid.' },
        { status: 400 }
      );
    }

    if (!paymentMethod) {
      return NextResponse.json(
        { success: false, message: 'Metode pembayaran wajib dipilih.' },
        { status: 400 }
      );
    }

    const actor = await getActor(req);
    // Booking baru memakai tahap DP/pelunasan. Endpoint lama tetap dipakai UI
    // admin, tetapi otomatis memverifikasi tahap berikutnya agar kompatibel.
    const installmentData = await getInstallments(code);
    if (installmentData?.booking.installments.length) {
      const preferredKind = body.paymentStage === 'SETTLEMENT' ? 'SETTLEMENT' : 'DP';
      const target = installmentData.booking.installments.find((item) => item.kind === preferredKind && item.status !== 'VERIFIED')
        ?? installmentData.booking.installments.find((item) => item.status !== 'VERIFIED');
      if (!target) return NextResponse.json({ success: false, message: 'Semua tahap pembayaran sudah diverifikasi.' }, { status: 409 });
      const result = await verifyInstallment(code, target.id, { method: paymentMethod, proofUrl, note, verifiedBy: actor.name, approved: true });
      if (!result) return NextResponse.json({ success: false, message: 'Booking tidak ditemukan atau dibatalkan.' }, { status: 404 });
      await recordAudit({ action: 'BOOKING_INSTALLMENT_VERIFIED', entity: 'booking_installment', entityId: target.id, actorId: actor.id, actorName: actor.name, actorRole: actor.role, ip: clientIp(req), metadata: { bookingCode: code, kind: target.kind, amount: target.amount, fullyPaid: result.fullyPaid } });
      return NextResponse.json({ success: true, installment: { id: result.installment.id, kind: result.installment.kind, amount: result.installment.amount, status: result.installment.status }, message: result.fullyPaid ? 'Pelunasan diverifikasi. Booking lunas.' : `DP Rp ${target.amount.toLocaleString('id-ID')} diverifikasi. Booking dikonfirmasi.` });
    }

    // Pastikan hold yang lewat waktu tidak dapat ditandai lunas.
    await releaseExpiredHolds();
    const before = await getBookingByCode(code);
    if (!before) {
      return NextResponse.json({ success: false, message: 'Booking tidak ditemukan.' }, { status: 404 });
    }
    if (before.status === 'PAID') {
      return NextResponse.json(
        { success: false, message: 'Booking sudah lunas sebelumnya.' },
        { status: 409 }
      );
    }
    if (before.status !== 'PENDING') {
      return NextResponse.json(
        { success: false, message: 'Hanya booking PENDING yang dapat dikonfirmasi manual.' },
        { status: 409 }
      );
    }

    const booking = await markBookingPaid(code, {
      paymentMethod,
      proofUrl,
      manualNote: note,
      confirmedBy: actor.name,
      raw: { source: 'MANUAL_ADMIN', proofUrl: proofUrl ?? null, note: note ?? null },
    });
    if (!booking) {
      return NextResponse.json(
        { success: false, message: 'Booking sudah tidak aktif atau gagal dikonfirmasi.' },
        { status: 409 }
      );
    }

    await recordAudit({
      action: 'BOOKING_PAYMENT_CONFIRMED',
      entity: 'booking',
      entityId: booking.id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { bookingCode: booking.bookingCode, amount: booking.totalAmount, paymentMethod, proofUrl, note },
    });

    await sendWhatsAppMessage(
      booking.user.phone,
      `Pembayaran manual diterima ✅\nKode booking: ${booking.bookingCode}\n` +
        `${booking.field.name} · ${booking.bookingDate.toISOString().slice(0, 10)} · ${String(
          booking.startHour
        ).padStart(2, '0')}:00-${String(booking.endHour).padStart(2, '0')}:00\n` +
        `Total: Rp ${booking.totalAmount.toLocaleString('id-ID')}\nMetode: ${paymentMethod}\n` +
        'Terima kasih, tunjukkan pesan ini saat datang.'
    );

    const sync = await n8nAutomationService.notifyBookingPaid({
      bookingCode: booking.bookingCode,
      fieldName: booking.field.name,
      bookingDate: booking.bookingDate.toISOString().slice(0, 10),
      startHour: booking.startHour,
      endHour: booking.endHour,
      customerName: booking.user.fullName,
      customerPhone: booking.user.phone,
      paymentMethod,
      totalAmount: booking.totalAmount,
      paidAt: new Date().toISOString(),
    });
    if (sync.success && sync.mode === 'SENT') await markBookingLedgerSynced(booking.id);

    return NextResponse.json({
      success: true,
      booking: { code: booking.bookingCode, status: 'PAID', paymentMethod, proofUrl: proofUrl ?? null },
      message: 'Pembayaran manual dikonfirmasi. Ledger, audit, dan notifikasi telah dibuat.',
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
