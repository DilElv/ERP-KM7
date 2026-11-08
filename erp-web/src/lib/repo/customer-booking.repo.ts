/**
 * Sisi pelanggan: rincian DP/pelunasan + unggah bukti transfer.
 *
 * Akses diverifikasi dengan nomor WhatsApp pemilik booking (bukan hanya kode
 * booking) supaya tautan yang tersebar tidak membocorkan data pelanggan lain.
 */

import { prisma } from '@/lib/prisma';
import { normalizePhone } from '@/lib/otp';
import { MINIMUM_DP_AMOUNT } from './booking.repo';

export interface PublicInstallment {
  id: string;
  kind: 'DP' | 'SETTLEMENT';
  amount: number;
  status: string;
  paymentMethod: string | null;
  proofUrl: string | null;
  note: string | null;
  verifiedAt: string | null;
}

export interface PublicBookingView {
  bookingCode: string;
  customerName: string;
  customerPhoneMasked: string;
  fieldName: string;
  bookingDate: string;
  startHour: number;
  endHour: number;
  totalAmount: number;
  status: string;
  paymentStatus: string;
  verifiedAmount: number;
  remainingAmount: number;
  minimumDp: number;
  installments: PublicInstallment[];
}

const maskPhone = (phone: string) => {
  const digits = phone.replace(/\D/g, '');
  if (digits.length <= 4) return '****';
  return `${digits.slice(0, 4)}****${digits.slice(-3)}`;
};

export async function getPublicBooking(
  bookingCode: string,
  phoneInput: string
): Promise<PublicBookingView | null> {
  const phone = normalizePhone(phoneInput);
  if (!phone) return null;

  const booking = await prisma.booking.findUnique({
    where: { bookingCode },
    include: {
      field: { select: { name: true } },
      user: { select: { fullName: true, phone: true } },
      payment: { select: { status: true } },
      installments: { orderBy: { createdAt: 'asc' } },
    },
  });
  if (!booking) return null;
  if (normalizePhone(booking.user.phone) !== phone) return null;

  const verifiedAmount = booking.installments
    .filter((row) => row.status === 'VERIFIED')
    .reduce((total, row) => total + row.amount, 0);

  return {
    bookingCode: booking.bookingCode,
    customerName: booking.user.fullName,
    customerPhoneMasked: maskPhone(booking.user.phone),
    fieldName: booking.field.name,
    bookingDate: booking.bookingDate.toISOString().slice(0, 10),
    startHour: booking.startHour,
    endHour: booking.endHour,
    totalAmount: booking.totalAmount,
    status: booking.status,
    paymentStatus: booking.payment?.status ?? 'PENDING',
    verifiedAmount,
    remainingAmount: Math.max(booking.totalAmount - verifiedAmount, 0),
    minimumDp: Math.min(MINIMUM_DP_AMOUNT, booking.totalAmount),
    installments: booking.installments.map((row) => ({
      id: row.id,
      kind: row.kind === 'SETTLEMENT' ? 'SETTLEMENT' : 'DP',
      amount: row.amount,
      status: row.status,
      paymentMethod: row.paymentMethod,
      proofUrl: row.proofUrl,
      note: row.note,
      verifiedAt: row.verifiedAt?.toISOString() ?? null,
    })),
  };
}

/** Simpan bukti transfer pelanggan; selalu masuk antrean REVIEW admin. */
export async function submitCustomerProof(input: {
  bookingCode: string;
  phone: string;
  kind: 'DP' | 'SETTLEMENT';
  proofUrl: string;
  note?: string;
}) {
  const view = await getPublicBooking(input.bookingCode, input.phone);
  if (!view) throw new Error('Kode booking dan nomor WhatsApp tidak cocok.');

  const target = view.installments.find((row) => row.kind === input.kind);
  if (!target) throw new Error('Tahap pembayaran tidak ditemukan pada booking ini.');
  if (target.status === 'VERIFIED') throw new Error('Tahap pembayaran ini sudah diverifikasi admin.');
  if (target.status === 'VOID') throw new Error('Tahap pembayaran ini sudah dibatalkan.');

  if (input.kind === 'SETTLEMENT') {
    const dp = view.installments.find((row) => row.kind === 'DP');
    if (!dp || dp.status !== 'VERIFIED') {
      throw new Error('Unggah bukti DP dan tunggu verifikasi admin sebelum pelunasan.');
    }
  }

  return prisma.bookingInstallment.update({
    where: { id: target.id },
    data: {
      status: 'REVIEW',
      proofUrl: input.proofUrl.slice(0, 500),
      note: input.note?.slice(0, 500) || null,
    },
  });
}
