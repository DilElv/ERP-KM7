/**
 * Data contoh (mock seed) KM7 Minisoccer ERP.
 *
 * SELURUH data contoh project ini berasal dari file ini. File ini dipakai
 * sebagai referensi seed & konstanta statis (label lapangan, jam operasional,
 * daftar hari libur). Data yang bisa berubah (jadwal, keuangan) kini hidup di
 * PostgreSQL dan diakses lewat `@/lib/repo/*`, bukan lagi disimpan di memori.
 *
 * File ini murni data + tipe, tanpa efek samping, sehingga aman diimpor
 * baik dari server (API routes / services) maupun dari client component.
 *
 * CATATAN HARGA: tarif sewa TIDAK ada di sini, melainkan di
 * `src/modules/pricing/pricing.ts` (KM7 Rate Card) agar jadi satu-satunya
 * sumber kalkulasi harga (sesuai Rule #1 PRD).
 */

import type {
  ExternalRevenueRecord,
  ExternalRevenueCategory,
  FieldName,
  SlotStatus,
  TransactionExportRow,
} from './types';

/* ------------------------------------------------------------------ */
/* Lapangan                                                            */
/* ------------------------------------------------------------------ */

export interface FieldInfo {
  name: FieldName;
  label: string;
  size: string;
  specs: string;
}

export const FIELDS: Record<FieldName, FieldInfo> = {
  A: {
    name: 'A',
    label: 'Lapangan A',
    size: '25x15m',
    specs: 'Rumput Pro FIFA · Lampu 800 Lux',
  },
  B: {
    name: 'B',
    label: 'Lapangan B',
    size: '20x13m',
    specs: 'Serbaguna · 5v5 / 6v6',
  },
};

/**
 * Jam operasional KM7: 06:00 - 24:00.
 * Slot dibentuk untuk jam 6 s/d 23 (18 slot), masing-masing 1 jam.
 */
export const OPENING_HOUR = 6;
export const CLOSING_HOUR = 24;

/* ------------------------------------------------------------------ */
/* Hari libur nasional                                                 */
/* ------------------------------------------------------------------ */

export interface HolidayInfo {
  date: string; // YYYY-MM-DD
  name: string;
}

/**
 * Daftar hari libur nasional (SAMPLE — ganti dengan SKB resmi terbaru).
 * Tanggal di sini diperlakukan sama seperti Sabtu/Minggu untuk tarif.
 */
export const HOLIDAYS: HolidayInfo[] = [
  { date: '2026-01-01', name: 'Tahun Baru Masehi' },
  { date: '2026-03-19', name: 'Hari Suci Nyepi' },
  { date: '2026-05-01', name: 'Hari Buruh Internasional' },
  { date: '2026-06-01', name: 'Hari Lahir Pancasila' },
  { date: '2026-08-17', name: 'Hari Kemerdekaan RI' },
  { date: '2026-12-25', name: 'Hari Raya Natal' },
];

export const HOLIDAY_DATES: Set<string> = new Set(HOLIDAYS.map((h) => h.date));

/* ------------------------------------------------------------------ */
/* Jadwal slot                                                         */
/* ------------------------------------------------------------------ */

/** Satu slot jadwal yang punya status selain AVAILABLE (booked / blocked). */
export interface ScheduleSeedItem {
  field: FieldName;
  date: string; // YYYY-MM-DD
  hour: number;
  status: SlotStatus;
  bookedBy?: string;
  price?: number;
}

/**
 * Hanya slot BOOKED / BLOCKED yang perlu didaftarkan.
 * Sisanya otomatis dianggap AVAILABLE saat jadwal dibangun.
 *
 * Harga contoh (2026-10-14 = Rabu / WEEKDAY):
 *  - Regular Day (06-16) = Rp640.000 / 2 jam → Rp320.000 / jam
 *  - Prime Time (16-22)  = Rp1.760.000 / 2 jam → Rp880.000 / jam
 */
export const SCHEDULE_SEED: ScheduleSeedItem[] = [
  // Lapangan A — 2026-10-14
  { field: 'A', date: '2026-10-14', hour: 9, status: 'BOOKED', bookedBy: 'Komunitas Alam Sutera FC', price: 320_000 },
  { field: 'A', date: '2026-10-14', hour: 10, status: 'BOOKED', bookedBy: 'Komunitas Alam Sutera FC', price: 320_000 },
  { field: 'A', date: '2026-10-14', hour: 12, status: 'BLOCKED', bookedBy: 'Perawatan Siang' },
  { field: 'A', date: '2026-10-14', hour: 16, status: 'BOOKED', bookedBy: 'Banten Youth Academy', price: 880_000 },
  { field: 'A', date: '2026-10-14', hour: 19, status: 'BOOKED', bookedBy: 'Serpong United', price: 880_000 },
  { field: 'A', date: '2026-10-14', hour: 20, status: 'BOOKED', bookedBy: 'Serpong United', price: 880_000 },
  { field: 'A', date: '2026-10-14', hour: 21, status: 'BOOKED', bookedBy: 'BSD Warriors', price: 880_000 },

  // Lapangan B — 2026-10-14
  { field: 'B', date: '2026-10-14', hour: 12, status: 'BLOCKED', bookedBy: 'Perawatan Siang' },
  { field: 'B', date: '2026-10-14', hour: 18, status: 'BOOKED', bookedBy: 'Futsal Gading FC', price: 880_000 },
  { field: 'B', date: '2026-10-14', hour: 19, status: 'BOOKED', bookedBy: 'Futsal Gading FC', price: 880_000 },
];

/* ------------------------------------------------------------------ */
/* Karyawan & shift                                                    */
/* ------------------------------------------------------------------ */

export interface EmployeeInfo {
  id: string;
  nama: string;
  posisi: string;
  shift: string;
  status: 'ACTIVE' | 'INACTIVE';
  phone: string;
}

export const EMPLOYEES_SEED: EmployeeInfo[] = [
  {
    id: 'EMP-001',
    nama: 'Joko Susilo',
    posisi: 'Petugas Parkir & Keamanan',
    shift: '07:00 - 15:00 WIB',
    status: 'ACTIVE',
    phone: '6281234567890',
  },
  {
    id: 'EMP-002',
    nama: 'Bambang Wijaya',
    posisi: 'Operator Lapangan & Lampu',
    shift: '15:00 - 23:00 WIB',
    status: 'ACTIVE',
    phone: '6281298765432',
  },
  {
    id: 'EMP-003',
    nama: 'Siti Lestari',
    posisi: 'Kasir & Kebersihan Area',
    shift: '08:00 - 16:00 WIB',
    status: 'ACTIVE',
    phone: '6281311223344',
  },
];

/** Nomor WhatsApp staf resmi yang boleh melaporkan setoran parkir. */
export const REGISTERED_STAFF_PHONES: Set<string> = new Set([
  ...EMPLOYEES_SEED.map((e) => e.phone),
  '6285712345678',
]);

/* ------------------------------------------------------------------ */
/* Keuangan                                                            */
/* ------------------------------------------------------------------ */

export const EXTERNAL_REVENUE_SEED: ExternalRevenueRecord[] = [
  {
    id: 'EXT-001',
    tanggal: '2026-10-14',
    kategori: 'PARKING',
    deskripsi: 'Setoran Parkir Pagi via WA (Joko Susilo)',
    nominal: 180_000,
    sumber: 'WHATSAPP_AI',
    metode: 'TUNAI',
    status: 'VERIFIED',
    syncedToSheets: true,
  },
  {
    id: 'EXT-002',
    tanggal: '2026-10-14',
    kategori: 'PARKING',
    deskripsi: 'Setoran Parkir Sore via WA (Joko Susilo)',
    nominal: 240_000,
    sumber: 'WHATSAPP_AI',
    metode: 'TUNAI',
    status: 'VERIFIED',
    syncedToSheets: true,
  },
];

/** Transaksi awal yang tampil di tabel dashboard admin (2026-10-14 = Rabu). */
export const TRANSACTIONS_SEED: TransactionExportRow[] = [
  {
    Tanggal: '2026-10-14',
    Kategori: 'BOOKING_LAPANGAN',
    Deskripsi: 'Lapangan A (19:00 - 21:00) Serpong United',
    Sumber: 'WEB',
    Metode: 'QRIS (Xendit)',
    Nominal: 1_760_000,
    Status: 'PAID',
  },
  {
    Tanggal: '2026-10-14',
    Kategori: 'BOOKING_LAPANGAN',
    Deskripsi: 'Lapangan B (18:00 - 20:00) Futsal Gading',
    Sumber: 'WHATSAPP_BOT',
    Metode: 'BCA Virtual Account',
    Nominal: 1_760_000,
    Status: 'PAID',
  },
  {
    Tanggal: '2026-10-14',
    Kategori: 'EXTERNAL_PARKIR',
    Deskripsi: 'Parkir Pagi via WA (Joko Susilo)',
    Sumber: 'WHATSAPP_AI',
    Metode: 'TUNAI',
    Nominal: 180_000,
    Status: 'VERIFIED',
  },
  {
    Tanggal: '2026-10-14',
    Kategori: 'EXTERNAL_PARKIR',
    Deskripsi: 'Parkir Sore via WA (Joko Susilo)',
    Sumber: 'WHATSAPP_AI',
    Metode: 'TUNAI',
    Nominal: 240_000,
    Status: 'VERIFIED',
  },
];

/** Kategori pendapatan eksternal yang dikenali sistem. */
export const EXTERNAL_REVENUE_CATEGORIES: ExternalRevenueCategory[] = ['PARKING', 'OTHERS'];
