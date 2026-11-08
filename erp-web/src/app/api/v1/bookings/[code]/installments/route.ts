import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { getInstallments, submitInstallmentProof, verifyInstallment, voidInstallment } from '@/lib/repo/booking-installment.repo';
import { recordAudit } from '@/lib/repo/audit.repo';

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  const { code } = await params;
  const data = await getInstallments(code);
  if (!data) return NextResponse.json({ success: false, message: 'Booking tidak ditemukan.' }, { status: 404 });
  return NextResponse.json({ success: true, bookingCode: code, totalAmount: data.booking.totalAmount, verifiedAmount: data.verifiedAmount, remainingAmount: data.remainingAmount, installments: data.booking.installments });
}

/** Bukti pelanggan bisa diterima melalui jalur terautentikasi/admin lalu masuk review. */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  try {
    const { code } = await params;
    const body = await req.json();
    const kind = body.kind === 'SETTLEMENT' ? 'SETTLEMENT' : 'DP';
    const proofUrl = String(body.proofUrl ?? '').trim();
    if (!proofUrl) return NextResponse.json({ success: false, message: 'Bukti transfer wajib diunggah.' }, { status: 400 });
    const installment = await submitInstallmentProof(code, kind, proofUrl, String(body.note ?? ''));
    if (!installment) return NextResponse.json({ success: false, message: 'Booking tidak ditemukan.' }, { status: 404 });
    return NextResponse.json({ success: true, installment, message: 'Bukti pembayaran masuk antrean verifikasi.' });
  } catch (err: any) { return NextResponse.json({ success: false, message: err.message }, { status: 400 }); }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  try {
    const { code } = await params;
    const body = await req.json();
    const installmentId = String(body.installmentId ?? '');
    const actor = await getActor(req);

    if (String(body.action ?? '').toUpperCase() === 'VOID') {
      if (!installmentId) {
        return NextResponse.json(
          { success: false, message: 'Pembayaran yang dibatalkan wajib dipilih.' },
          { status: 400 }
        );
      }
      const voided = await voidInstallment(code, installmentId, {
        verifiedBy: actor.name,
        note: String(body.note ?? ''),
      });
      if (!voided) {
        return NextResponse.json(
          { success: false, message: 'Booking tidak ditemukan atau sudah dibatalkan.' },
          { status: 404 }
        );
      }
      await recordAudit({
        action: 'BOOKING_INSTALLMENT_VOIDED',
        entity: 'booking_installment',
        entityId: installmentId,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        ip: clientIp(req),
        metadata: {
          bookingCode: code,
          kind: voided.installment.kind,
          amount: voided.installment.amount,
          remainingVerified: voided.remainingVerified,
          note: String(body.note ?? ''),
        },
      });
      return NextResponse.json({
        success: true,
        result: { installment: voided.installment, remainingVerified: voided.remainingVerified },
        message: 'Pembayaran dibatalkan (reversal). Saldo ledger dan status booking telah disesuaikan.',
      });
    }

    const method = String(body.paymentMethod ?? '').trim().slice(0, 60);
    if (!installmentId || !method) return NextResponse.json({ success: false, message: 'Pembayaran dan metode wajib diisi.' }, { status: 400 });
    const result = await verifyInstallment(code, installmentId, { method, verifiedBy: actor.name, note: String(body.note ?? ''), proofUrl: body.proofUrl ? String(body.proofUrl) : undefined, approved: body.approved !== false });
    if (!result) return NextResponse.json({ success: false, message: 'Booking tidak ditemukan atau sudah dibatalkan.' }, { status: 404 });
    await recordAudit({ action: result.installment.status === 'VERIFIED' ? 'BOOKING_INSTALLMENT_VERIFIED' : 'BOOKING_INSTALLMENT_REJECTED', entity: 'booking_installment', entityId: installmentId, actorId: actor.id, actorName: actor.name, actorRole: actor.role, ip: clientIp(req), metadata: { bookingCode: code, kind: result.installment.kind, amount: result.installment.amount, fullyPaid: result.fullyPaid } });
    return NextResponse.json({ success: true, result, message: result.installment.status === 'VERIFIED' ? (result.fullyPaid ? 'Pelunasan diverifikasi. Booking lunas.' : 'DP diverifikasi. Booking dikonfirmasi.') : 'Pembayaran ditolak.' });
  } catch (err: any) { return NextResponse.json({ success: false, message: err.message }, { status: 400 }); }
}
