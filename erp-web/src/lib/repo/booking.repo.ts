/**
 * Repositori Booking / Payment / Ledger (PRD v2 §3, §5, §7).
 *
 * Semua operasi yang mengubah slot + booking + payment dijalankan dalam
 * SATU `$transaction` supaya tidak mungkin setengah jadi:
 *   - klaim slot bersifat kondisional (hanya status AVAILABLE yang boleh diubah),
 *   - booking selalu punya baris Payment,
 *   - pendapatan baru masuk ledger saat webhook pembayaran sah (status PAID).
 */

import { prisma } from '@/lib/prisma';

const toDbDate = (dateStr: string) => new Date(`${dateStr}T00:00:00.000Z`);
const pad = (h: number) => String(h).padStart(2, '0');

/** Durasi hold slot sebelum pembayaran kedaluwarsa. */
export const HOLD_MINUTES = 30;
export const MINIMUM_DP_AMOUNT = 300_000;

export class SlotUnavailableError extends Error {
  readonly hour: number;

  constructor(hour: number) {
    super(`Slot jam ${pad(hour)}:00 sudah tidak tersedia.`);
    this.name = 'SlotUnavailableError';
    this.hour = hour;
  }
}

export interface CreateBookingParams {
  fieldName: 'A' | 'B';
  bookingDate: string;
  startHour: number;
  endHour: number;
  customerName: string;
  customerPhone: string;
  totalAmount: number;
  bookingCode: string;
  idempotencyKey: string;
  expiresAt: Date;
  bookingSource?: string;
  hourlyPrice: (hour: number) => number;
}

/**
 * Lepaskan hold yang sudah kedaluwarsa.
 * Slot kembali AVAILABLE, payment jadi EXPIRED, booking jadi CANCELLED.
 */
export async function releaseExpiredHolds(now = new Date()): Promise<number> {
  const expired = await prisma.booking.findMany({
    where: {
      status: 'PENDING',
      expiresAt: { lt: now },
      // DP yang sudah diverifikasi mengunci jadwal sampai pelunasan, sehingga
      // tidak boleh dilepas oleh job hold kedaluwarsa.
      installments: { none: { status: 'VERIFIED', kind: 'DP' } },
    },
    select: { id: true },
  });
  if (expired.length === 0) return 0;

  const ids = expired.map((b) => b.id);

  await prisma.$transaction([
    prisma.fieldSchedule.updateMany({
      where: { bookingId: { in: ids } },
      data: { status: 'AVAILABLE', bookedBy: null, price: null, bookingId: null },
    }),
    prisma.payment.updateMany({
      where: { bookingId: { in: ids }, status: 'PENDING' },
      data: { status: 'EXPIRED' },
    }),
    prisma.booking.updateMany({
      where: { id: { in: ids } },
      data: { status: 'CANCELLED', idempotencyKey: null },
    }),
  ]);

  return ids.length;
}

/** Booking aktif (PENDING/PAID) untuk kunci idempotency tertentu. */
export async function findActiveBookingByIdempotencyKey(key: string) {
  return prisma.booking.findFirst({
    where: { idempotencyKey: key, status: { in: ['PENDING', 'PAID'] } },
    include: { payment: true },
  });
}

/**
 * Buat booking + klaim slot secara atomik.
 * Melempar `SlotUnavailableError` bila ada slot yang sudah terisi.
 */
export async function createBookingAtomic(p: CreateBookingParams) {
  const date = toDbDate(p.bookingDate);

  return prisma.$transaction(
    async (tx) => {
      const field = await tx.field.findUnique({
        where: { code: p.fieldName },
        select: { id: true },
      });
      if (!field) throw new Error(`Lapangan ${p.fieldName} tidak ditemukan di database.`);

      // Identitas minimum pelanggan disimpan sebagai user (role USER).
      // Nomor yang sudah terdaftar (mis. staf/admin) TIDAK diubah namanya oleh
      // input publik — mencegah penimpaan identitas lewat form booking.
      const user = await tx.user.upsert({
        where: { phone: p.customerPhone },
        update: {},
        create: { phone: p.customerPhone, fullName: p.customerName, role: 'USER' },
        select: { id: true },
      });

      const booking = await tx.booking.create({
        data: {
          bookingCode: p.bookingCode,
          idempotencyKey: p.idempotencyKey,
          userId: user.id,
          fieldId: field.id,
          bookingDate: date,
          startHour: p.startHour,
          endHour: p.endHour,
          totalAmount: p.totalAmount,
          status: 'PENDING',
          bookingSource: p.bookingSource ?? 'WEB',
          expiresAt: p.expiresAt,
          payment: {
            create: {
              amount: p.totalAmount,
              status: 'PENDING',
            },
          },
          installments: {
            create: [
              {
                paymentCode: `${p.bookingCode}-DP`,
                kind: 'DP',
                amount: Math.min(MINIMUM_DP_AMOUNT, p.totalAmount),
              },
              ...(p.totalAmount > MINIMUM_DP_AMOUNT
                ? [{ paymentCode: `${p.bookingCode}-PELUNASAN`, kind: 'SETTLEMENT', amount: p.totalAmount - MINIMUM_DP_AMOUNT }]
                : []),
            ],
          },
        },
        select: { id: true, bookingCode: true, totalAmount: true },
      });

      for (let hour = p.startHour; hour < p.endHour; hour++) {
        const price = p.hourlyPrice(hour);
        const existing = await tx.fieldSchedule.findUnique({
          where: { unique_field_date_hour: { fieldId: field.id, date, hour } },
          select: { id: true, status: true },
        });

        if (!existing) {
          try {
            await tx.fieldSchedule.create({
              data: {
                fieldId: field.id,
                date,
                hour,
                status: 'BOOKED',
                bookedBy: p.customerName,
                price,
                bookingId: booking.id,
              },
            });
          } catch {
            // Bentrok unique (field, date, hour) → ada yang mendahului.
            throw new SlotUnavailableError(hour);
          }
          continue;
        }

        // Klaim kondisional: hanya baris yang masih AVAILABLE yang boleh diubah.
        const claimed = await tx.fieldSchedule.updateMany({
          where: { id: existing.id, status: 'AVAILABLE' },
          data: {
            status: 'BOOKED',
            bookedBy: p.customerName,
            price,
            bookingId: booking.id,
          },
        });

        if (claimed.count === 0) throw new SlotUnavailableError(hour);
      }

      return booking;
    },
    { isolationLevel: 'Serializable', timeout: 20000 }
  );
}

/** Simpan ID & URL invoice dari gateway ke baris Payment. */
export async function attachInvoice(bookingId: string, invoiceId: string, paymentUrl: string) {
  await prisma.payment.updateMany({
    where: { bookingId },
    data: { xenditInvoiceId: invoiceId, paymentUrl },
  });
}

/** Batalkan booking PENDING dan lepaskan slot (dipakai bila invoice gagal dibuat). */
export async function cancelPendingBooking(bookingId: string) {
  await prisma.$transaction([
    prisma.fieldSchedule.updateMany({
      where: { bookingId },
      data: { status: 'AVAILABLE', bookedBy: null, price: null, bookingId: null },
    }),
    prisma.payment.updateMany({
      where: { bookingId, status: 'PENDING' },
      data: { status: 'FAILED' },
    }),
    prisma.booking.update({
      where: { id: bookingId },
      data: { status: 'CANCELLED', idempotencyKey: null },
    }),
  ]);
}

/**
 * Tandai booking lunas HANYA dari sumber tervalidasi (webhook gateway).
 * Idempoten: pemanggilan ulang tidak menggandakan baris ledger.
 */
export async function markBookingPaid(
  bookingCode: string,
  opts: {
    paymentMethod?: string;
    paidAt?: Date;
    raw?: unknown;
    proofUrl?: string;
    manualNote?: string;
    confirmedBy?: string;
  } = {}
) {
  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { bookingCode },
      include: {
        field: { select: { name: true } },
        user: { select: { fullName: true, phone: true } },
      },
    });
    if (!booking) return null;
    // Booking yang sudah dibatalkan/expired tidak boleh dihidupkan kembali
    // lewat callback terlambat atau konfirmasi manual.
    if (booking.status === 'CANCELLED') return null;

    const paidAt = opts.paidAt ?? new Date();

    await tx.payment.updateMany({
      where: { bookingId: booking.id },
      data: {
        status: 'PAID',
        paidAt,
        paymentMethod: opts.paymentMethod ?? 'QRIS',
        ...(opts.proofUrl !== undefined ? { proofUrl: opts.proofUrl } : {}),
        ...(opts.manualNote !== undefined ? { manualNote: opts.manualNote } : {}),
        ...(opts.confirmedBy !== undefined ? { confirmedBy: opts.confirmedBy } : {}),
        ...(opts.raw !== undefined ? { rawWebhook: opts.raw as never } : {}),
      },
    });

    if (booking.status !== 'PAID') {
      await tx.booking.update({ where: { id: booking.id }, data: { status: 'PAID' } });
    }

    // Ledger: satu baris per booking (unique bookingId) → tidak double count.
    await tx.transaction.upsert({
      where: { bookingId: booking.id },
      update: { amount: booking.totalAmount, status: 'PAID' },
      create: {
        type: 'BOOKING_REVENUE',
        bookingId: booking.id,
        amount: booking.totalAmount,
        description: `${booking.field.name} · ${booking.bookingDate
          .toISOString()
          .slice(0, 10)} · ${pad(booking.startHour)}:00-${pad(booking.endHour)}:00`,
        category: 'BOOKING_LAPANGAN',
        source: booking.bookingSource,
        method: opts.paymentMethod ?? 'QRIS',
        status: 'PAID',
        transactionDate: booking.bookingDate,
      },
    });

    return booking;
  });
}

export async function getBookingByCode(bookingCode: string) {
  return prisma.booking.findUnique({
    where: { bookingCode },
    include: {
      payment: true,
      field: { select: { name: true, code: true } },
      user: { select: { fullName: true, phone: true } },
    },
  });
}

/* ------------------------------------------------------------------ */
/* Daftar booking admin + pembatalan / reschedule                      */
/* ------------------------------------------------------------------ */

export interface AdminBookingRow {
  id: string;
  bookingCode: string;
  fieldCode: 'A' | 'B';
  fieldName: string;
  date: string;
  startHour: number;
  endHour: number;
  totalAmount: number;
  status: string;
  customerName: string;
  customerPhone: string;
  paymentStatus: string | null;
  paymentMethod: string | null;
  proofUrl: string | null;
  manualNote: string | null;
  confirmedBy: string | null;
  expiresAt: string;
}

/** Daftar booking satu tanggal untuk panel admin. */
export async function listBookingsByDate(date: string): Promise<AdminBookingRow[]> {
  const rows = await prisma.booking.findMany({
    where: { bookingDate: toDbDate(date) },
    include: {
      payment: true,
      field: { select: { name: true, code: true } },
      user: { select: { fullName: true, phone: true } },
    },
    orderBy: [{ startHour: 'asc' }, { bookingCode: 'asc' }],
  });

  return rows.map((b) => ({
    id: b.id,
    bookingCode: b.bookingCode,
    fieldCode: (b.field.code === 'B' ? 'B' : 'A') as 'A' | 'B',
    fieldName: b.field.name,
    date: b.bookingDate.toISOString().slice(0, 10),
    startHour: b.startHour,
    endHour: b.endHour,
    totalAmount: b.totalAmount,
    status: b.status,
    customerName: b.user.fullName,
    customerPhone: b.user.phone,
    paymentStatus: b.payment?.status ?? null,
    paymentMethod: b.payment?.paymentMethod ?? null,
    proofUrl: b.payment?.proofUrl ?? null,
    manualNote: b.payment?.manualNote ?? null,
    confirmedBy: b.payment?.confirmedBy ?? null,
    expiresAt: b.expiresAt.toISOString(),
  }));
}

/**
 * Batalkan booking.
 * - Slot dilepas.
 * - Booking PAID → payment REFUNDED + baris ledger `REFUND_BOOKING` negatif.
 * - Booking PENDING → payment FAILED, tanpa baris ledger.
 *
 * Idempoten: pemanggilan ulang pada booking CANCELLED tidak membuat refund baru.
 */
export async function cancelBooking(
  bookingCode: string,
  opts: { reason: string }
) {
  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { bookingCode },
      include: { payment: true },
    });
    if (!booking) return null;
    if (booking.status === 'CANCELLED') return booking;

    await tx.fieldSchedule.updateMany({
      where: { bookingId: booking.id },
      data: { status: 'AVAILABLE', bookedBy: null, price: null, bookingId: null },
    });

    if (booking.status === 'PAID') {
      await tx.payment.updateMany({
        where: { bookingId: booking.id },
        data: { status: 'REFUNDED' },
      });

      await tx.transaction.create({
        data: {
          type: 'REFUND',
          amount: -booking.totalAmount,
          description: `Refund ${bookingCode} — ${opts.reason}`,
          category: 'REFUND_BOOKING',
          source: 'ADMIN_MANUAL',
          method: booking.payment?.paymentMethod ?? 'QRIS',
          status: 'PAID',
          // Tanggal ledger mengikuti tanggal main agar pembatalan menetralkan
          // pendapatan pada periode yang sama (bukan meninggalkan pendapatan
          // "hantu" di periode jadwal).
          transactionDate: booking.bookingDate,
        },
      });
    } else {
      await tx.payment.updateMany({
        where: { bookingId: booking.id, status: 'PENDING' },
        data: { status: 'FAILED' },
      });
    }

    return tx.booking.update({
      where: { id: booking.id },
      data: { status: 'CANCELLED', idempotencyKey: null },
    });
  });
}

export interface RescheduleParams {
  date: string;
  startHour: number;
  endHour: number;
  totalAmount: number;
  hourlyPrice: (hour: number) => number;
}

/**
 * Pindahkan booking ke tanggal/jam lain secara atomik.
 *
 * Booking yang sudah PAID hanya boleh dipindahkan bila totalnya TIDAK berubah;
 * bila harga berbeda, admin harus membatalkan (refund otomatis) lalu membuat
 * booking baru. Ini menjaga ledger tetap mencerminkan uang yang benar-benar
 * diterima — tidak ada penyesuaian "piutang" yang tidak pernah dibayar.
 */
export async function rescheduleBooking(bookingCode: string, p: RescheduleParams) {
  const newDate = toDbDate(p.date);

  return prisma.$transaction(
    async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { bookingCode },
        include: { payment: true },
      });
      if (!booking) return null;
      if (booking.status === 'CANCELLED') throw new Error('Booking sudah dibatalkan.');

      // Lepas slot lama; transaksi akan rollback bila klaim slot baru gagal.
      await tx.fieldSchedule.updateMany({
        where: { bookingId: booking.id },
        data: { status: 'AVAILABLE', bookedBy: null, price: null, bookingId: null },
      });

      for (let hour = p.startHour; hour < p.endHour; hour++) {
        const price = p.hourlyPrice(hour);
        const existing = await tx.fieldSchedule.findUnique({
          where: {
            unique_field_date_hour: { fieldId: booking.fieldId, date: newDate, hour },
          },
          select: { id: true, status: true },
        });

        if (!existing) {
          try {
            await tx.fieldSchedule.create({
              data: {
                fieldId: booking.fieldId,
                date: newDate,
                hour,
                status: 'BOOKED',
                bookedBy: booking.bookingCode,
                price,
                bookingId: booking.id,
              },
            });
          } catch {
            throw new SlotUnavailableError(hour);
          }
          continue;
        }

        const claimed = await tx.fieldSchedule.updateMany({
          where: { id: existing.id, status: 'AVAILABLE' },
          data: { status: 'BOOKED', bookedBy: booking.bookingCode, price, bookingId: booking.id },
        });
        if (claimed.count === 0) throw new SlotUnavailableError(hour);
      }

      const updated = await tx.booking.update({
        where: { id: booking.id },
        data: {
          bookingDate: newDate,
          startHour: p.startHour,
          endHour: p.endHour,
          totalAmount: p.totalAmount,
        },
      });

      await tx.payment.updateMany({
        where: { bookingId: booking.id },
        data: { amount: p.totalAmount },
      });

      return updated;
    },
    { isolationLevel: 'Serializable', timeout: 20000 }
  );
}
