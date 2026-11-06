/**
 * Validasi permintaan booking — satu sumber kebenaran untuk server & klien.
 *
 * Server memanggil ini di `POST /api/v1/bookings`; form di landing page
 * memakai fungsi yang SAMA supaya pesan error yang dilihat pelanggan identik
 * dengan aturan yang ditegakkan server (tidak ada aturan "hanya di klien").
 *
 * File ini murni (tanpa Prisma / Node API) sehingga aman diimpor di browser.
 */

import { todayISO } from '@/lib/date';
import { isValidPhone, normalizePhone } from '@/lib/phone';
import { OPENING_HOUR, CLOSING_HOUR } from '@/lib/mock-data';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_NAME_LENGTH = 80;
const MIN_NAME_LENGTH = 2;

export const BOOKING_SOURCES = ['WEB', 'WHATSAPP', 'ADMIN_MANUAL'] as const;
export type BookingSource = (typeof BOOKING_SOURCES)[number];

export interface BookingRequestRaw {
  field?: unknown;
  date?: unknown;
  startHour?: unknown;
  endHour?: unknown;
  customerName?: unknown;
  customerPhone?: unknown;
  customerEmail?: unknown;
  source?: unknown;
}

export interface ValidatedBooking {
  fieldName: 'A' | 'B';
  bookingDate: string;
  startHour: number;
  endHour: number;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  bookingSource: BookingSource;
}

export type BookingValidation =
  | { ok: true; data: ValidatedBooking }
  | { ok: false; message: string };

export interface ValidateBookingOptions {
  /** Tanggal "hari ini" menurut WIB. Bisa di-override untuk pengujian. */
  today?: string;
  /** Jam sekarang (0-23) menurut WIB, untuk menolak jam yang sudah lewat. */
  nowHour?: number;
  /** Set `true` untuk input admin yang boleh mengisi tanggal/jam lampau. */
  allowPast?: boolean;
}

const isCalendarDate = (value: string) => {
  if (!DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
};

const asInt = (value: unknown): number | null => {
  if (typeof value === 'number' && Number.isInteger(value)) return value;
  if (typeof value === 'string' && /^\d{1,2}$/.test(value.trim())) return Number(value.trim());
  return null;
};

const asText = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/**
 * Terapkan seluruh aturan booking. Mengembalikan data yang sudah bersih
 * (`ok: true`) atau satu pesan error yang siap ditampilkan (`ok: false`).
 */
export function validateBookingRequest(
  raw: BookingRequestRaw,
  options: ValidateBookingOptions = {}
): BookingValidation {
  const today = options.today ?? todayISO();
  const { nowHour, allowPast = false } = options;

  // --- Lapangan -------------------------------------------------------------
  const field = asText(raw.field).toUpperCase();
  if (field !== 'A' && field !== 'B') {
    return { ok: false, message: 'Pilih lapangan A atau B.' };
  }

  // --- Tanggal --------------------------------------------------------------
  const date = asText(raw.date);
  if (!date) {
    return { ok: false, message: 'Tanggal booking wajib diisi.' };
  }
  if (!isCalendarDate(date)) {
    return { ok: false, message: 'Format tanggal tidak valid (contoh yang benar: 2026-10-14).' };
  }
  if (!allowPast && date < today) {
    return { ok: false, message: `Tanggal ${date} sudah lewat. Silakan pilih tanggal hari ini atau setelahnya.` };
  }

  // --- Jam ------------------------------------------------------------------
  const startHour = asInt(raw.startHour);
  const endHour = asInt(raw.endHour);

  if (startHour === null || endHour === null) {
    return { ok: false, message: 'Jam mulai dan jam selesai wajib diisi.' };
  }
  if (startHour < OPENING_HOUR || endHour > CLOSING_HOUR) {
    return {
      ok: false,
      message: `Jam operasional arena adalah ${String(OPENING_HOUR).padStart(2, '0')}:00 - ${String(CLOSING_HOUR).padStart(2, '0')}:00.`,
    };
  }
  if (endHour <= startHour) {
    return { ok: false, message: 'Jam selesai harus lebih besar dari jam mulai.' };
  }
  if (endHour - startHour > 6) {
    return { ok: false, message: 'Durasi sewa maksimal 6 jam per transaksi.' };
  }
  if (!allowPast && date === today && typeof nowHour === 'number' && startHour <= nowHour) {
    return {
      ok: false,
      message: `Jam ${String(startHour).padStart(2, '0')}:00 sudah terlewat hari ini. Silakan pilih jam berikutnya.`,
    };
  }

  // --- Data pelanggan -------------------------------------------------------
  const customerName = asText(raw.customerName);
  if (customerName.length < MIN_NAME_LENGTH) {
    return { ok: false, message: 'Nama / tim minimal 2 karakter.' };
  }
  if (customerName.length > MAX_NAME_LENGTH) {
    return { ok: false, message: `Nama / tim maksimal ${MAX_NAME_LENGTH} karakter.` };
  }

  const customerPhoneRaw = asText(raw.customerPhone);
  if (!customerPhoneRaw) {
    return { ok: false, message: 'Nomor WhatsApp wajib diisi.' };
  }
  if (!isValidPhone(customerPhoneRaw)) {
    return { ok: false, message: 'Nomor WhatsApp tidak valid. Contoh: 081234567890.' };
  }

  const customerEmail = asText(raw.customerEmail);
  if (customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
    return { ok: false, message: 'Format email tidak valid.' };
  }

  const sourceRaw = asText(raw.source).toUpperCase();
  const bookingSource = (BOOKING_SOURCES as readonly string[]).includes(sourceRaw)
    ? (sourceRaw as BookingSource)
    : 'WEB';

  return {
    ok: true,
    data: {
      fieldName: field as 'A' | 'B',
      bookingDate: date,
      startHour,
      endHour,
      customerName,
      customerPhone: normalizePhone(customerPhoneRaw),
      customerEmail: customerEmail || undefined,
      bookingSource,
    },
  };
}
