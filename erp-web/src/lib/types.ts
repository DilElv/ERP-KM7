/**
 * Tipe domain bersama untuk KM7 Minisoccer ERP.
 * Satu sumber kebenaran agar tidak ada lagi definisi tipe yang terduplikasi.
 */

/** Identitas lapangan. KM7 punya dua lapangan: A (utama) dan B (serbaguna). */
export type FieldName = 'A' | 'B';

/** Status sebuah slot jadwal per jam. */
export type SlotStatus = 'AVAILABLE' | 'BOOKED' | 'BLOCKED';

/** Kategori pendapatan eksternal (di luar sewa lapangan). */
export type ExternalRevenueCategory = 'PARKING' | 'OTHERS';

/** Sumber pencatatan transaksi. */
export type TransactionSource = 'WEB' | 'WHATSAPP' | 'WHATSAPP_AI' | 'WHATSAPP_BOT' | 'ADMIN_MANUAL';

/** Satu baris transaksi pada rekap keuangan (dipakai tabel dashboard & ekspor CSV). */
export interface TransactionExportRow {
  Tanggal: string;
  Kategori: string;
  Deskripsi: string;
  Sumber: string;
  Metode: string;
  Nominal: number;
  Status: string;
}

/** Catatan pendapatan eksternal (parkir / lainnya). */
export interface ExternalRevenueRecord {
  id: string;
  tanggal: string;
  kategori: ExternalRevenueCategory | string;
  deskripsi: string;
  nominal: number;
  sumber: string;
  metode: string;
  status: string;
  syncedToSheets: boolean;
}

/** Tipe hari untuk kalkulasi harga (KM7 Rate Card). */
export type DayType = 'MONDAY' | 'WEEKDAY' | 'WEEKEND_HOLIDAY';

/** Satu baris aturan harga: band waktu x tipe hari, harga resmi per 2 jam (IDR). */
export interface PricingRule {
  dayType: DayType;
  /** Jam mulai (inklusif), format 24 jam. */
  startHour: number;
  /** Jam selesai (eksklusif). */
  endHour: number;
  /** Harga resmi KM7 untuk 2 jam pada band ini. */
  pricePer2Hours: number;
}
