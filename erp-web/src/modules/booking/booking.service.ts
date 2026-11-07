import { createHash, randomBytes } from 'crypto';
import { acquireSlotMutex } from './slot-lock';
import { calculateSlotPresentation, type SlotStatus } from '../calendar/color-logic';
import { FIELDS, OPENING_HOUR, CLOSING_HOUR } from '@/lib/mock-data';
import { getScheduleForFieldDate } from '@/lib/repo/schedule.repo';
import { getHolidayDateSet } from '@/lib/repo/holiday.repo';
import {
  HOLD_MINUTES,
  SlotUnavailableError,
  attachInvoice,
  cancelPendingBooking,
  createBookingAtomic,
  findActiveBookingByIdempotencyKey,
  releaseExpiredHolds,
} from '@/lib/repo/booking.repo';
import { xenditService } from '../payment/xendit.service';
import { pricingService } from '../pricing/pricing';
import { sendWhatsAppMessage } from '../wa/wa-sender';
import type { FieldName } from '@/lib/types';

export interface CreateBookingInput {
  fieldName: FieldName;
  bookingDate: string; // YYYY-MM-DD
  startHour: number;   // e.g. 19
  endHour: number;     // e.g. 21
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  bookingSource?: 'WEB' | 'WHATSAPP' | 'ADMIN_MANUAL';
}

export type ManualBookingInput = CreateBookingInput;

export interface BookingResponse {
  success: boolean;
  bookingCode?: string;
  totalAmount?: number;
  paymentUrl?: string;
  message: string;
}

const pad = (h: number) => String(h).padStart(2, '0');

const prismaErrorCode = (err: unknown): string | undefined =>
  typeof err === 'object' && err !== null && 'code' in err
    ? String((err as { code?: unknown }).code)
    : undefined;

export class BookingService {
  /** Tarif per jam (pro-rata dari rate card resmi per 2 jam). */
  hourlyRate(dateStr: string, hour: number, holidays?: Set<string>): number {
    return pricingService.hourlyRate(dateStr, hour, holidays);
  }

  /** Total biaya untuk sederet jam. */
  calculatePrice(dateStr: string, hours: number[], holidays?: Set<string>): number {
    return pricingService.calculateBookingTotal(dateStr, hours, holidays);
  }

  /** Ketersediaan slot satu hari penuh (06:00 - 24:00) dari database. */
  async getAvailability(fieldName: FieldName, dateStr: string) {
    // Hold yang kedaluwarsa dilepas lebih dulu supaya slot tampil tersedia lagi.
    await releaseExpiredHolds();

    const holidays = await getHolidayDateSet();
    const rows = await getScheduleForFieldDate(fieldName, dateStr);
    const statusByHour = new Map(rows.map((r) => [r.hour, r.status]));

    const slots = [];
    for (let h = OPENING_HOUR; h < CLOSING_HOUR; h++) {
      const status: SlotStatus = statusByHour.get(h) ?? 'AVAILABLE';
      const presentation = calculateSlotPresentation(status, h);

      slots.push({
        hour: h,
        timeSlot: `${pad(h)}:00 - ${pad(h + 1)}:00`,
        status,
        price: this.hourlyRate(dateStr, h, holidays),
        presentation,
      });
    }
    return slots;
  }

  /**
   * Booking manual dari admin: slot langsung dikunci tanpa membuat invoice.
   * Pembayaran dikonfirmasi terpisah dari dashboard agar nominal ledger tidak
   * pernah tercatat sebelum admin benar-benar menerima pembayaran.
   */
  async createManualBooking(input: ManualBookingInput): Promise<BookingResponse> {
    const hoursToBook: number[] = [];
    for (let h = input.startHour; h < input.endHour; h++) {
      hoursToBook.push(h);
    }
    if (hoursToBook.length === 0) {
      return { success: false, message: 'Rentang jam booking tidak valid.' };
    }

    await releaseExpiredHolds();
    const holidays = await getHolidayDateSet();

    const idempotencyKey = createHash('sha256')
      .update(
        [
          input.fieldName,
          input.bookingDate,
          input.startHour,
          input.endHour,
          input.customerPhone,
          'ADMIN_MANUAL',
        ].join('|')
      )
      .digest('hex');

    const existingBooking = await findActiveBookingByIdempotencyKey(idempotencyKey);
    if (existingBooking) {
      return {
        success: true,
        bookingCode: existingBooking.bookingCode,
        totalAmount: existingBooking.totalAmount,
        message: 'Booking manual ini sudah tercatat sebelumnya.',
      };
    }

    const lock = await acquireSlotMutex(input.fieldName, input.bookingDate, hoursToBook, 45);
    if (!lock.acquired) {
      return {
        success: false,
        message: lock.message || 'Slot yang dipilih baru saja dipesan oleh orang lain.',
      };
    }

    const totalAmount = this.calculatePrice(input.bookingDate, hoursToBook, holidays);
    const cleanDate = input.bookingDate.replace(/-/g, '');
    const suffix = randomBytes(2).toString('hex').toUpperCase();
    const bookingCode = `KM7-${cleanDate}-${input.fieldName}${pad(input.startHour)}${pad(
      input.endHour
    )}-${suffix}`;
    // Booking manual tetap PENDING sampai admin menandai pembayaran. Masa hold
    // panjang membuatnya tidak ikut kedaluwarsa dalam 30 menit seperti checkout web.
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    let createdId: string | null = null;
    try {
      const created = await createBookingAtomic({
        fieldName: input.fieldName,
        bookingDate: input.bookingDate,
        startHour: input.startHour,
        endHour: input.endHour,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        totalAmount,
        bookingCode,
        idempotencyKey,
        expiresAt,
        bookingSource: 'ADMIN_MANUAL',
        hourlyPrice: (hour) => this.hourlyRate(input.bookingDate, hour, holidays),
      });
      createdId = created.id;

      return {
        success: true,
        bookingCode: created.bookingCode,
        totalAmount,
        message: 'Booking manual dibuat. Slot sudah dikunci; konfirmasi pembayaran dari tabel booking saat uang diterima.',
      };
    } catch (error: unknown) {
      if (createdId) await cancelPendingBooking(createdId).catch(() => undefined);
      if (error instanceof SlotUnavailableError) {
        return { success: false, message: error.message };
      }
      if (prismaErrorCode(error) === 'P2002') {
        const again = await findActiveBookingByIdempotencyKey(idempotencyKey);
        if (again) {
          return {
            success: true,
            bookingCode: again.bookingCode,
            totalAmount: again.totalAmount,
            message: 'Booking manual ini sudah tercatat sebelumnya.',
          };
        }
      }
      const message = error instanceof Error ? error.message : 'Kesalahan tidak diketahui';
      return { success: false, message: `Gagal memproses booking manual: ${message}` };
    } finally {
      await lock.release();
    }
  }

  /** Reservasi slot: hold atomik + invoice gateway + idempotensi. */
  async createBooking(input: CreateBookingInput): Promise<BookingResponse> {
    const hoursToBook: number[] = [];
    for (let h = input.startHour; h < input.endHour; h++) {
      hoursToBook.push(h);
    }

    if (hoursToBook.length === 0) {
      return { success: false, message: 'Rentang jam booking tidak valid.' };
    }

    // Bebaskan hold kedaluwarsa sebelum menghitung ketersediaan.
    await releaseExpiredHolds();

    const holidays = await getHolidayDateSet();

    // Kunci idempotensi: input sama (lapangan+tanggal+jam+nomor) tidak boleh
    // menghasilkan dua booking, walau tombol diklik berkali-kali.
    const idempotencyKey = createHash('sha256')
      .update(
        [
          input.fieldName,
          input.bookingDate,
          input.startHour,
          input.endHour,
          input.customerPhone,
        ].join('|')
      )
      .digest('hex');

    const existingBooking = await findActiveBookingByIdempotencyKey(idempotencyKey);
    if (existingBooking) {
      return {
        success: true,
        bookingCode: existingBooking.bookingCode,
        totalAmount: existingBooking.totalAmount,
        paymentUrl: existingBooking.payment?.paymentUrl ?? undefined,
        message:
          existingBooking.status === 'PAID'
            ? 'Booking ini sudah dibayar. Tunjukkan kode booking saat datang.'
            : 'Booking ini masih menunggu pembayaran. Silakan lanjutkan pembayaran.',
      };
    }

    // Mutex in-process: mempercepat penolakan tanpa menyentuh DB.
    const lock = await acquireSlotMutex(input.fieldName, input.bookingDate, hoursToBook, 45);
    if (!lock.acquired) {
      return {
        success: false,
        message: lock.message || 'Slot yang dipilih baru saja dipesan oleh orang lain.',
      };
    }

    const totalAmount = this.calculatePrice(input.bookingDate, hoursToBook, holidays);
    const cleanDate = input.bookingDate.replace(/-/g, '');
    const suffix = randomBytes(2).toString('hex').toUpperCase();
    const bookingCode = `KM7-${cleanDate}-${input.fieldName}${pad(input.startHour)}${pad(
      input.endHour
    )}-${suffix}`;
    const expiresAt = new Date(Date.now() + HOLD_MINUTES * 60_000);

    let createdId: string | null = null;

    try {
      // 1) Booking + Payment + klaim slot, semuanya atomik.
      const created = await createBookingAtomic({
        fieldName: input.fieldName,
        bookingDate: input.bookingDate,
        startHour: input.startHour,
        endHour: input.endHour,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        totalAmount,
        bookingCode,
        idempotencyKey,
        expiresAt,
        bookingSource: input.bookingSource ?? 'WEB',
        hourlyPrice: (hour) => this.hourlyRate(input.bookingDate, hour, holidays),
      });
      createdId = created.id;

      // 2) Invoice gateway (mock bila XENDIT_SECRET_KEY kosong).
      const invoice = await xenditService.createInvoice({
        externalId: bookingCode,
        amount: totalAmount,
        description: `${FIELDS[input.fieldName].label} · ${input.bookingDate} · ${pad(
          input.startHour
        )}:00-${pad(input.endHour)}:00`,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        customerEmail: input.customerEmail,
      });

      await attachInvoice(created.id, invoice.invoiceId, invoice.paymentUrl);

      // Notifikasi WhatsApp ke pelanggan (console di mode dev).
      await sendWhatsAppMessage(
        input.customerPhone,
        `Halo ${input.customerName}, booking ${created.bookingCode} berhasil dibuat.\n` +
          `${FIELDS[input.fieldName].label} · ${input.bookingDate} · ${pad(input.startHour)}:00-${pad(
            input.endHour
          )}:00\n` +
          `Total: Rp ${totalAmount.toLocaleString('id-ID')}\n` +
          `Selesaikan pembayaran dalam ${HOLD_MINUTES} menit:\n${invoice.paymentUrl}`
      );

      return {
        success: true,
        bookingCode: created.bookingCode,
        totalAmount,
        paymentUrl: invoice.paymentUrl,
        message:
          `Booking dibuat. Selesaikan pembayaran dalam ${HOLD_MINUTES} menit sebelum slot dilepas.`,
      };
    } catch (error: unknown) {
      // Jangan tinggalkan slot ter-hold kalau invoice/DB gagal.
      if (createdId) await cancelPendingBooking(createdId).catch(() => undefined);

      if (error instanceof SlotUnavailableError) {
        return { success: false, message: error.message };
      }

      // Balapan idempotensi: transaksi lain menang lebih dulu.
      if (prismaErrorCode(error) === 'P2002') {
        const again = await findActiveBookingByIdempotencyKey(idempotencyKey);
        if (again) {
          return {
            success: true,
            bookingCode: again.bookingCode,
            totalAmount: again.totalAmount,
            paymentUrl: again.payment?.paymentUrl ?? undefined,
            message: 'Booking ini masih menunggu pembayaran.',
          };
        }
      }

      const message = error instanceof Error ? error.message : 'Kesalahan tidak diketahui';
      return { success: false, message: `Gagal memproses booking: ${message}` };
    } finally {
      await lock.release();
    }
  }
}

export const bookingService = new BookingService();
