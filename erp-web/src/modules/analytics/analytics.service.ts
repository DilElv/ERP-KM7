/**
 * Layanan Analitik Keuangan & Agregasi Pendapatan KM7 Minisoccer.
 *
 * PRD v2 §7: pendapatan HANYA dihitung dari ledger yang sudah terverifikasi
 * (`transactions` — terisi saat webhook pembayaran sah), bukan dari slot
 * yang sekadar berstatus BOOKED. Pengeluaran diambil dari tabel `expenses`.
 *
 * Modul ini SERVER-ONLY.
 */

import { generateTransactionCSV } from '@/lib/csv';
import {
  countBookingRevenueByDate,
  getTransactionsInRange,
  sumBookingNetByDate,
  sumExternalRevenueByCategory,
} from '@/lib/repo/finance.repo';
import { getExpensesInRange, sumExpensesByDate } from '@/lib/repo/expense.repo';
import type { TransactionExportRow } from '@/lib/types';

export type { TransactionExportRow };

export interface RevenueSummary {
  period: 'DAILY' | 'WEEKLY' | 'MONTHLY';
  /** Pendapatan sewa lapangan yang benar-benar sudah lunas. */
  totalBookingRevenue: number;
  totalExternalRevenue: {
    parking: number;
    others: number;
    total: number;
  };
  /** Total uang masuk (booking + eksternal). */
  grandTotal: number;
  /** Total pengeluaran terverifikasi pada periode yang sama. */
  totalExpense: number;
  /** grandTotal − totalExpense. */
  netBalance: number;
  bookingCount: number;
}

export class AnalyticsService {
  /** Rekap ringkasan pendapatan harian. */
  async getRevenueSummary(dateStr: string): Promise<RevenueSummary> {
    const [totalBookingRevenue, parking, others, totalExpense, bookingCount] = await Promise.all([
      sumBookingNetByDate(dateStr),
      sumExternalRevenueByCategory(dateStr, 'PARKING'),
      sumExternalRevenueByCategory(dateStr, 'OTHERS'),
      sumExpensesByDate(dateStr),
      countBookingRevenueByDate(dateStr),
    ]);

    return this.buildSummary(
      'DAILY',
      totalBookingRevenue,
      parking,
      others,
      totalExpense,
      bookingCount
    );
  }

  /**
   * Rekap ringkasan untuk rentang tanggal (laporan mingguan / bulanan).
   * Dihitung dari ledger yang sama agar konsisten dengan halaman harian.
   */
  async getRevenueSummaryRange(
    startDate: string,
    endDate: string,
    period: 'WEEKLY' | 'MONTHLY'
  ): Promise<RevenueSummary> {
    const [ledger, expenses] = await Promise.all([
      getTransactionsInRange(startDate, endDate),
      getExpensesInRange(startDate, endDate),
    ]);

    let totalBookingRevenue = 0;
    let parking = 0;
    let others = 0;
    let bookingCount = 0;

    for (const t of ledger) {
      if (t.status !== 'PAID') continue;

      if (t.kategori === 'BOOKING_LAPANGAN') {
        totalBookingRevenue += t.nominal;
        bookingCount += 1;
      } else if (t.kategori === 'REFUND_BOOKING' || t.kategori === 'BOOKING_ADJUSTMENT') {
        totalBookingRevenue += t.nominal;
      } else if (t.kategori === 'EXTERNAL_PARKING') {
        parking += t.nominal;
      } else if (t.kategori === 'EXTERNAL_OTHERS') {
        others += t.nominal;
      }
    }

    const totalExpense = expenses
      .filter((e) => e.status === 'VERIFIED')
      .reduce((acc, e) => acc + e.nominal, 0);

    return this.buildSummary(
      period,
      totalBookingRevenue,
      parking,
      others,
      totalExpense,
      bookingCount
    );
  }

  private buildSummary(
    period: RevenueSummary['period'],
    totalBookingRevenue: number,
    parking: number,
    others: number,
    totalExpense: number,
    bookingCount: number
  ): RevenueSummary {
    const externalTotal = parking + others;
    const grandTotal = totalBookingRevenue + externalTotal;

    return {
      period,
      totalBookingRevenue,
      totalExternalRevenue: { parking, others, total: externalTotal },
      grandTotal,
      totalExpense,
      netBalance: grandTotal - totalExpense,
      bookingCount,
    };
  }

  /**
   * Data transaksi untuk diekspor (CSV/Excel/PDF), dibangun dari ledger.
   * Pengeluaran dimasukkan sebagai nominal negatif agar total = arus kas bersih.
   */
  async getTransactionsForExport(
    startDate: string,
    endDate: string
  ): Promise<TransactionExportRow[]> {
    const [ledger, expenses] = await Promise.all([
      getTransactionsInRange(startDate, endDate),
      getExpensesInRange(startDate, endDate),
    ]);

    const revenueRows: TransactionExportRow[] = ledger.map((r) => ({
      Tanggal: r.tanggal,
      Kategori: r.kategori,
      Deskripsi: r.deskripsi,
      Sumber: r.sumber,
      Metode: r.metode,
      Nominal: r.nominal,
      Status: r.status,
    }));

    const expenseRows: TransactionExportRow[] = expenses.map((e) => ({
      Tanggal: e.tanggal,
      Kategori: `EXPENSE_${e.kategori}`,
      Deskripsi: e.deskripsi,
      Sumber: e.aktor ?? 'ADMIN_MANUAL',
      Metode: e.metode,
      Nominal: -e.nominal,
      Status: e.status,
    }));

    return [...revenueRows, ...expenseRows].sort((a, b) => a.Tanggal.localeCompare(b.Tanggal));
  }

  /** Generate CSV format string. */
  generateCSV(rows: TransactionExportRow[]): string {
    return generateTransactionCSV(rows);
  }
}

export const analyticsService = new AnalyticsService();
