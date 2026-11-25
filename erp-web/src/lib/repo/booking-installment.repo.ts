import { prisma } from '@/lib/prisma';
import { paymentMethodLabel, paymentStageLabel } from '@/lib/payment-label';
import { MINIMUM_DP_AMOUNT } from './booking.repo';
import { sendWhatsAppMessage } from '@/modules/wa/wa-sender';
import { syncPendingSheets } from '@/modules/automation/sheets-sync.service';

export async function getInstallments(bookingCode: string) {
  const booking = await prisma.booking.findUnique({
    where: { bookingCode },
    include: { installments: { orderBy: { createdAt: 'asc' } }, field: { select: { name: true } }, user: { select: { fullName: true, phone: true } } },
  });
  if (!booking) return null;
  const verifiedAmount = booking.installments
    .filter((item) => item.status === 'VERIFIED')
    .reduce((total, item) => total + item.amount, 0);
  return { booking, verifiedAmount, remainingAmount: Math.max(booking.totalAmount - verifiedAmount, 0) };
}

/** Bukti transfer dari pelanggan selalu masuk review, tidak pernah otomatis lunas. */
export async function submitInstallmentProof(
  bookingCode: string,
  kind: 'DP' | 'SETTLEMENT',
  proofUrl: string,
  note?: string
) {
  const data = await getInstallments(bookingCode);
  if (!data) return null;
  const installment = data.booking.installments.find((item) => item.kind === kind);
  if (!installment) throw new Error('Tahap pembayaran tidak ditemukan.');
  if (installment.status === 'VERIFIED') throw new Error('Tahap pembayaran ini sudah diverifikasi.');
  return prisma.bookingInstallment.update({
    where: { id: installment.id },
    data: { status: 'REVIEW', proofUrl, note: note?.slice(0, 500) || null },
  });
}

/** Batalkan pembayaran yang sudah terverifikasi (reversal) dengan jejak audit. */
export async function voidInstallment(
  bookingCode: string,
  installmentId: string,
  opts: { verifiedBy: string; note?: string }
) {
  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { bookingCode },
      include: { installments: true, field: { select: { name: true } }, user: { select: { fullName: true, phone: true } } },
    });
    if (!booking || booking.status === 'CANCELLED') return null;
    const installment = booking.installments.find((item) => item.id === installmentId);
    if (!installment) throw new Error('Pembayaran tidak ditemukan.');
    if (installment.status !== 'VERIFIED') {
      throw new Error('Hanya pembayaran VERIFIED yang dapat dibatalkan.');
    }

    const voidedAt = new Date();
    const updated = await tx.bookingInstallment.update({
      where: { id: installment.id },
      data: {
        status: 'VOID',
        verifiedBy: opts.verifiedBy,
        verifiedAt: voidedAt,
        note: opts.note?.slice(0, 500) || installment.note,
      },
    });

    // Baris ledger negatif (reversal) agar saldo kembali dan audit tetap utuh.
    await tx.transaction.create({
      data: {
        type: 'BOOKING_REVENUE',
        amount: -installment.amount,
        description: `Reversal ${paymentStageLabel(installment.kind)} · ${booking.bookingCode} · ${booking.field.name} · ${booking.user.fullName}`,
        category: 'REFUND_BOOKING',
        source: booking.bookingSource,
        method: installment.paymentMethod ?? 'REVERSAL',
        status: 'PAID',
        transactionDate: voidedAt,
      },
    });

    const remainingVerified = booking.installments
      .filter((item) => item.status === 'VERIFIED' && item.id !== installment.id)
      .reduce((total, item) => total + item.amount, 0);
    await tx.booking.update({
      where: { id: booking.id },
      data: { status: remainingVerified >= booking.totalAmount ? 'PAID' : 'PENDING' },
    });
    // Reversal mengembalikan status tagihan lama ke belum lunas.
    await tx.payment.updateMany({
      where: { bookingId: booking.id },
      data: { status: 'PENDING', paidAt: null },
    });

    // Baris reversal juga perlu dikirim ke Sheets.
    void syncPendingSheets(100).catch(() => undefined);

    return { booking, installment: updated, remainingVerified };
  });
}

export async function verifyInstallment(
  bookingCode: string,
  installmentId: string,
  opts: { method: string; verifiedBy: string; note?: string; proofUrl?: string; approved: boolean }
) {
  const result = await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { bookingCode },
      include: { installments: true, field: { select: { name: true } }, user: { select: { fullName: true, phone: true } } },
    });
    if (!booking || booking.status === 'CANCELLED') return null;
    const installment = booking.installments.find((item) => item.id === installmentId);
    if (!installment) throw new Error('Pembayaran tidak ditemukan.');
    if (installment.status === 'VERIFIED') throw new Error('Pembayaran sudah diverifikasi sebelumnya.');

    if (!opts.approved) {
      await tx.bookingInstallment.update({ where: { id: installment.id }, data: { status: 'REJECTED', verifiedBy: opts.verifiedBy, verifiedAt: new Date(), note: opts.note?.slice(0, 500) || installment.note } });
      return { booking, installment: { ...installment, status: 'REJECTED' }, fullyPaid: false, remainingAmount: booking.totalAmount - booking.installments.filter((item) => item.status === 'VERIFIED').reduce((total, item) => total + item.amount, 0) };
    }

    const verifiedAt = new Date();
    const updated = await tx.bookingInstallment.update({
      where: { id: installment.id },
      data: { status: 'VERIFIED', paymentMethod: opts.method, verifiedBy: opts.verifiedBy, verifiedAt, note: opts.note?.slice(0, 500) || installment.note, ...(opts.proofUrl ? { proofUrl: opts.proofUrl } : {}) },
    });
    const totalVerified = booking.installments
      .filter((item) => item.status === 'VERIFIED' || item.id === installment.id)
      .reduce((total, item) => total + item.amount, 0);
    const fullyPaid = totalVerified >= booking.totalAmount;

    // Enum booking lama dipertahankan demi kompatibilitas. DP tervalidasi
    // disimpan pada installment VERIFIED; booking menjadi PAID setelah lunas.
    await tx.booking.update({ where: { id: booking.id }, data: { status: fullyPaid ? 'PAID' : 'PENDING' } });
    if (fullyPaid) {
      // Sinkronkan baris Payment lama agar tabel admin tidak menampilkan
      // "Belum dibayar" padahal seluruh tahap sudah lunas.
      await tx.payment.updateMany({
        where: { bookingId: booking.id },
        data: {
          status: 'PAID',
          paymentMethod: opts.method,
          paidAt: verifiedAt,
          confirmedBy: opts.verifiedBy,
          ...(opts.proofUrl ? { proofUrl: opts.proofUrl } : {}),
        },
      });
    }
    // DP dicatat sebagai kas nyata saat diverifikasi. Pelunasan memakai bookingId
    // agar kompatibel dengan ledger lama yang membatasi satu relasi booking.
    await tx.transaction.create({
      data: {
        type: 'BOOKING_REVENUE',
        ...(updated.kind === 'SETTLEMENT' ? { bookingId: booking.id } : {}),
        amount: updated.amount,
        description: `${paymentStageLabel(updated.kind)} · ${booking.bookingCode} · ${booking.field.name} · ${booking.user.fullName}`,
        category: updated.kind === 'DP' ? 'BOOKING_DP' : 'BOOKING_SETTLEMENT',
        source: booking.bookingSource,
        method: opts.method,
        status: 'PAID',
        transactionDate: verifiedAt,
      },
    });
    return {
      booking,
      installment: updated,
      fullyPaid,
      minimumDp: MINIMUM_DP_AMOUNT,
      remainingAmount: Math.max(booking.totalAmount - totalVerified, 0),
    };
  });

  // Notifikasi WhatsApp setelah transaksi commit; kegagalan WA tidak
  // membatalkan pembayaran yang sudah sah.
  if (result && result.installment.status === 'VERIFIED') {
    const label = paymentStageLabel(result.installment.kind);
    const methodLabel = paymentMethodLabel(result.installment.paymentMethod);
    const bookingDate = result.booking.bookingDate.toISOString().slice(0, 10);
    const lines = [
      `${label} diterima ✅`,
      `Tim: ${result.booking.user.fullName}`,
      `Kode booking: ${result.booking.bookingCode}`,
      `${result.booking.field.name} · ${bookingDate} · ${String(result.booking.startHour).padStart(2, '0')}:00-${String(result.booking.endHour).padStart(2, '0')}:00`,
      `Jenis pembayaran: ${label}`,
      `Metode: ${methodLabel}`,
      `${label}: Rp ${result.installment.amount.toLocaleString('id-ID')}`,
      result.fullyPaid
        ? 'Status: LUNAS. Terima kasih!'
        : `Sisa pelunasan: Rp ${result.remainingAmount.toLocaleString('id-ID')}`,
      'Ketik *ADMIN* bila perlu bantuan.',
    ];
    void sendWhatsAppMessage(result.booking.user.phone, lines.join('\n')).catch(() => undefined);
    // Kirim baris ledger baru ke Google Sheets secara otomatis (best effort).
    void syncPendingSheets(100).catch(() => undefined);
  }

  return result;
}
