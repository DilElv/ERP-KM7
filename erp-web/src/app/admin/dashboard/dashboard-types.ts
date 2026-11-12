/** Tipe bersama untuk panel kalender dan keuangan dashboard admin. */

export interface SlotData {
  hour: number;
  status: 'AVAILABLE' | 'BOOKED' | 'BLOCKED';
  bookedBy?: string;
  price?: number;
}

/** Booking tanggal terpilih dari `/api/v1/bookings?scope=admin`. */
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
}

/** Tahap pembayaran DP/pelunasan dari `/api/v1/bookings/[code]/installments`. */
export interface BookingInstallmentRow {
  id: string;
  kind: 'DP' | 'SETTLEMENT';
  amount: number;
  status: string;
  paymentMethod: string | null;
  proofUrl: string | null;
  note: string | null;
  verifiedBy: string | null;
}

export interface BookingInstallmentInfo {
  totalAmount: number;
  verifiedAmount: number;
  remainingAmount: number;
  installments: BookingInstallmentRow[];
}

/** Hari libur dari `/api/v1/holidays`. */
export interface HolidayRow {
  id: string;
  date: string;
  name: string;
}

export interface SyncLogRow {
  id: string;
  event: string;
  targetHost: string | null;
  ok: boolean;
  httpStatus: number | null;
  attempts: number;
  durationMs: number | null;
  message: string | null;
  createdAt: string;
}

export interface SyncInfo {
  configured: { bookingPaid: boolean; externalRevenue: boolean; sheets?: boolean };
  enabled?: { waBotEnabled: boolean; sheetsSyncEnabled: boolean };
  stats: { total: number; failed: number };
  pending?: { revenue: number; expense: number };
  logs: SyncLogRow[];
}

/** Sakelar layanan dari `/api/v1/admin/services`. */
export interface ServiceSettingsInfo {
  waBotEnabled: boolean;
  sheetsSyncEnabled: boolean;
}

/** Ringkasan keuangan harian dari `/api/v1/analytics/summary`. */
export interface FinanceSummary {
  totalBookingRevenue: number;
  totalExternalRevenue: { parking: number; others: number; total: number };
  grandTotal: number;
  totalExpense: number;
  netBalance: number;
  bookingCount: number;
}

/** Ringkasan dua buku kas dari `/api/v1/analytics/ledgers`. */
export interface CashLedgerRow {
  ledgerId: 'KAS_PARKIR' | 'KAS_LAPANGAN';
  name: string;
  sheetTab: string;
  income: number;
  expense: number;
  net: number;
  transactions: number;
}

/** Baris pengeluaran dari `/api/v1/analytics/expenses`. */
export interface ExpenseRow {
  id: string;
  tanggal: string;
  kategori: string;
  deskripsi: string;
  nominal: number;
  metode: string;
  status: string;
  aktor: string | null;
  bukti: string | null;
}

export const BOOKINGS_PER_PAGE = 6;

export const bookingStatusClass = (status: string) =>
  status === 'PAID'
    ? 'bg-secondary-container text-on-secondary-container'
    : status === 'PENDING'
      ? 'bg-tertiary-container text-on-tertiary-container'
      : 'bg-surface-container text-on-surface-variant';

export const paymentStatusClass = (status: string | null) =>
  status === 'PAID'
    ? 'bg-secondary-container text-on-secondary-container'
    : status === 'PENDING'
      ? 'bg-tertiary-container text-on-tertiary-container'
      : 'bg-surface-container text-on-surface-variant';
