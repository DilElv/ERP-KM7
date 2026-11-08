import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/repo/audit.repo';
import { voidInstallment } from '@/lib/repo/booking-installment.repo';

/**
 * Alur approval refund berjenjang.
 * Admin membuat pengajuan, admin lain (bila ada) menyetujui. Persetujuan
 * menjalankan reversal ledger yang sudah ada, sehingga saldo & status booking
 * ikut terkoreksi dengan jejak audit.
 */

async function enrich(rows: Array<{
  id: string;
  bookingId: string;
  installmentId: string;
  amount: number;
  reason: string;
  status: string;
  requestedById: string | null;
  requestedByName: string | null;
  requestedAt: Date;
  reviewedByName: string | null;
  reviewedAt: Date | null;
  reviewNote: string | null;
}>) {
  const bookingIds = Array.from(new Set(rows.map((row) => row.bookingId)));
  const bookings = await prisma.booking.findMany({
    where: { id: { in: bookingIds } },
    select: {
      id: true,
      bookingCode: true,
      bookingDate: true,
      totalAmount: true,
      status: true,
      user: { select: { fullName: true, phone: true } },
      field: { select: { name: true } },
    },
  });
  const byId = new Map(bookings.map((row) => [row.id, row]));
  return rows.map((row) => {
    const booking = byId.get(row.bookingId);
    return {
      ...row,
      requestedAt: row.requestedAt.toISOString(),
      reviewedAt: row.reviewedAt?.toISOString() ?? null,
      bookingCode: booking?.bookingCode ?? '-',
      bookingDate: booking?.bookingDate.toISOString().slice(0, 10) ?? null,
      bookingStatus: booking?.status ?? null,
      bookingTotal: booking?.totalAmount ?? 0,
      customerName: booking?.user.fullName ?? '-',
      customerPhone: booking?.user.phone ?? '-',
      fieldName: booking?.field.name ?? '-',
    };
  });
}

/** GET /api/v1/refunds?status=PENDING */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const status = (searchParams.get('status') ?? '').toUpperCase();
  try {
    const rows = await prisma.refundRequest.findMany({
      where: status ? { status } : {},
      orderBy: { requestedAt: 'desc' },
      take: 200,
    });
    return NextResponse.json({ success: true, rows: await enrich(rows) });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

/** POST /api/v1/refunds { bookingCode, installmentId, reason } */
export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const body = await req.json();
    const bookingCode = String(body?.bookingCode ?? '').trim();
    const installmentId = String(body?.installmentId ?? '').trim();
    const reason = String(body?.reason ?? '').trim();
    if (!bookingCode || !installmentId || !reason) {
      return NextResponse.json(
        { success: false, message: 'Booking, pembayaran, dan alasan refund wajib diisi.' },
        { status: 400 }
      );
    }

    const booking = await prisma.booking.findUnique({
      where: { bookingCode },
      include: { installments: true },
    });
    if (!booking) return NextResponse.json({ success: false, message: 'Booking tidak ditemukan.' }, { status: 404 });
    const installment = booking.installments.find((row) => row.id === installmentId);
    if (!installment) {
      return NextResponse.json({ success: false, message: 'Pembayaran tidak ditemukan pada booking.' }, { status: 404 });
    }
    if (installment.status !== 'VERIFIED') {
      return NextResponse.json({ success: false, message: 'Hanya pembayaran VERIFIED yang dapat diajukan refund.' }, { status: 400 });
    }
    const existing = await prisma.refundRequest.findFirst({
      where: { installmentId, status: { in: ['PENDING', 'APPROVED'] } },
    });
    if (existing) {
      return NextResponse.json({ success: false, message: 'Pengajuan refund untuk pembayaran ini sudah ada.' }, { status: 409 });
    }

    const actor = await getActor(req);
    const row = await prisma.refundRequest.create({
      data: {
        bookingId: booking.id,
        installmentId,
        amount: installment.amount,
        reason: reason.slice(0, 500),
        requestedById: actor.id,
        requestedByName: actor.name,
      },
    });

    await recordAudit({
      action: 'REFUND_REQUEST_CREATE',
      entity: 'refund_request',
      entityId: row.id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { bookingCode, installmentId, amount: row.amount, reason },
    });

    return NextResponse.json({ success: true, row, message: 'Pengajuan refund dibuat dan menunggu persetujuan admin.' }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

/** PATCH /api/v1/refunds { id, action: APPROVE|REJECT|CANCEL, note? } */
export async function PATCH(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const body = await req.json();
    const id = String(body?.id ?? '').trim();
    const action = String(body?.action ?? '').toUpperCase();
    const note = String(body?.note ?? '').trim().slice(0, 500);
    if (!id || !['APPROVE', 'REJECT', 'CANCEL'].includes(action)) {
      return NextResponse.json({ success: false, message: 'Aksi refund tidak valid.' }, { status: 400 });
    }

    const request = await prisma.refundRequest.findUnique({ where: { id } });
    if (!request) return NextResponse.json({ success: false, message: 'Pengajuan refund tidak ditemukan.' }, { status: 404 });
    if (request.status !== 'PENDING') {
      return NextResponse.json({ success: false, message: 'Pengajuan ini sudah diproses.' }, { status: 409 });
    }

    const actor = await getActor(req);

    if (action === 'CANCEL' || action === 'REJECT') {
      const row = await prisma.refundRequest.update({
        where: { id },
        data: {
          status: action === 'CANCEL' ? 'CANCELLED' : 'REJECTED',
          reviewedById: actor.id,
          reviewedByName: actor.name,
          reviewedAt: new Date(),
          reviewNote: note || null,
        },
      });
      await recordAudit({
        action: `REFUND_REQUEST_${row.status}`,
        entity: 'refund_request',
        entityId: id,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        ip: clientIp(req),
        metadata: { note },
      });
      return NextResponse.json({ success: true, row, message: 'Pengajuan refund ditolak.' });
    }

    // Pemisahan tugas: bila ada admin lain, pemohon tidak boleh menyetujui sendiri.
    if (request.requestedById && request.requestedById === actor.id) {
      const otherAdmins = await prisma.user.count({
        where: { role: 'ADMIN', isActive: true, id: { not: actor.id } },
      });
      if (otherAdmins > 0) {
        return NextResponse.json(
          { success: false, message: 'Refund harus disetujui admin lain (pemisahan tugas).' },
          { status: 403 }
        );
      }
    }

    const booking = await prisma.booking.findUnique({
      where: { id: request.bookingId },
      select: { bookingCode: true },
    });
    if (!booking) {
      return NextResponse.json({ success: false, message: 'Booking terkait tidak ditemukan.' }, { status: 404 });
    }

    const voided = await voidInstallment(booking.bookingCode, request.installmentId, {
      verifiedBy: actor.name,
      note: note || `Refund disetujui: ${request.reason}`,
    });
    if (!voided) {
      return NextResponse.json({ success: false, message: 'Gagal melakukan reversal pembayaran.' }, { status: 409 });
    }

    const row = await prisma.refundRequest.update({
      where: { id },
      data: {
        status: 'APPROVED',
        reviewedById: actor.id,
        reviewedByName: actor.name,
        reviewedAt: new Date(),
        reviewNote: note || null,
      },
    });

    await recordAudit({
      action: 'REFUND_REQUEST_APPROVED',
      entity: 'refund_request',
      entityId: id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { bookingCode: booking.bookingCode, amount: request.amount, note },
    });

    return NextResponse.json({
      success: true,
      row,
      message: `Refund disetujui. Reversal Rp ${request.amount.toLocaleString('id-ID')} telah dicatat.`,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 400 });
  }
}
