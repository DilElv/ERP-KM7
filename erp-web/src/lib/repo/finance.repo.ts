/**
 * Repositori Keuangan (tabel `external_revenues` + `transactions`).
 *
 * Menangani pencatatan pendapatan eksternal (parkir / lainnya) dan
 * pencatatan buku besar transaksi (ledger) untuk audit & sinkronisasi.
 */

import { prisma } from '@/lib/prisma';
import { todayISO } from '@/lib/date';
import type { ExternalRevenueRecord } from '@/lib/types';

const toDbDate = (dateStr: string) => new Date(`${dateStr}T00:00:00.000Z`);
const fromDbDate = (d: Date) => d.toISOString().slice(0, 10);

type RawExternal = {
  id: string;
  type: string;
  amount: number;
  description: string;
  source: string | null;
  method: string | null;
  status: string | null;
  revenueDate: Date;
  syncedToSheets: boolean;
};

const mapExternal = (r: RawExternal): ExternalRevenueRecord => ({
  id: r.id,
  tanggal: fromDbDate(r.revenueDate),
  kategori: r.type,
  deskripsi: r.description,
  nominal: r.amount,
  sumber: r.source ?? 'ADMIN_MANUAL',
  metode: r.method ?? 'TUNAI',
  status: r.status ?? 'VERIFIED',
  syncedToSheets: r.syncedToSheets,
});

export interface CreateExternalRevenueInput {
  kategori: string; // PARKING | OTHERS
  deskripsi: string;
  nominal: number;
  tanggal?: string;
  sumber?: string;
  metode?: string;
  status?: string;
  reportedByPhone?: string;
  syncedToSheets?: boolean;
}

/**
 * Catat pendapatan eksternal sekaligus baris buku besar (`transactions`).
 */
export async function createExternalRevenue(
  input: CreateExternalRevenueInput
): Promise<ExternalRevenueRecord> {
  const tanggal = input.tanggal ?? todayISO();
  const source = input.sumber ?? 'ADMIN_MANUAL';
  const method = input.metode ?? 'TUNAI';
  const status = input.status ?? 'VERIFIED';
  const synced = input.syncedToSheets ?? false;

  const created = await prisma.externalRevenue.create({
    data: {
      type: input.kategori,
      amount: input.nominal,
      description: input.deskripsi,
      source,
      method,
      status,
      reportedByPhone: input.reportedByPhone ?? 'ADMIN',
      revenueDate: toDbDate(tanggal),
      syncedToSheets: synced,
      transaction: {
        create: {
          type: 'EXTERNAL_REVENUE',
          amount: input.nominal,
          description: input.deskripsi,
          category: `EXTERNAL_${input.kategori}`,
          source,
          method,
          status,
          transactionDate: toDbDate(tanggal),
          syncedToSheets: synced,
        },
      },
    },
  });

  return mapExternal(created);
}

/** Pendapatan eksternal pada satu tanggal (terbaru lebih dulu). */
export async function getExternalRevenueByDate(date: string): Promise<ExternalRevenueRecord[]> {
  const rows = await prisma.externalRevenue.findMany({
    where: { revenueDate: toDbDate(date) },
    orderBy: { createdAt: 'desc' },
  });
  return rows.map(mapExternal);
}

/** Pendapatan eksternal dalam rentang tanggal. */
export async function getExternalRevenueInRange(
  startDate: string,
  endDate: string
): Promise<ExternalRevenueRecord[]> {
  const rows = await prisma.externalRevenue.findMany({
    where: { revenueDate: { gte: toDbDate(startDate), lte: toDbDate(endDate) } },
    orderBy: [{ revenueDate: 'asc' }, { createdAt: 'asc' }],
  });
  return rows.map(mapExternal);
}

/** Total pendapatan eksternal per kategori pada satu tanggal. */
export async function sumExternalRevenueByCategory(
  date: string,
  category: string
): Promise<number> {
  const agg = await prisma.externalRevenue.aggregate({
    where: { revenueDate: toDbDate(date), type: category },
    _sum: { amount: true },
  });
  return agg._sum.amount ?? 0;
}

/* ------------------------------------------------------------------ */
/* Ledger uang masuk (tabel `transactions`)                             */
/* ------------------------------------------------------------------ */

export interface LedgerEntry {
  id: string;
  tanggal: string;
  kategori: string;
  deskripsi: string;
  nominal: number;
  sumber: string;
  metode: string;
  status: string;
}

/**
 * Buku besar uang masuk pada rentang tanggal.
 * Sumber tunggal laporan keuangan (PRD v2 §7 & §11.66).
 */
export async function getTransactionsInRange(
  startDate: string,
  endDate: string
): Promise<LedgerEntry[]> {
  const rows = await prisma.transaction.findMany({
    where: { transactionDate: { gte: toDbDate(startDate), lte: toDbDate(endDate) } },
    orderBy: [{ transactionDate: 'asc' }, { createdAt: 'asc' }],
  });

  return rows.map((r) => ({
    id: r.id,
    tanggal: fromDbDate(r.transactionDate),
    kategori: r.category,
    deskripsi: r.description,
    nominal: r.amount,
    sumber: r.source ?? '-',
    metode: r.method ?? '-',
    status: r.status ?? '-',
  }));
}

/** Kategori ledger yang memengaruhi pendapatan sewa lapangan (termasuk refund). */
const BOOKING_LEDGER_CATEGORIES = [
  'BOOKING_LAPANGAN',
  'BOOKING_DP',
  'BOOKING_SETTLEMENT',
  'REFUND_BOOKING',
  'BOOKING_ADJUSTMENT',
];

/** Total pendapatan sewa lapangan NETO (lunas − refund + penyesuaian) satu tanggal. */
export async function sumBookingNetByDate(date: string): Promise<number> {
  const agg = await prisma.transaction.aggregate({
    where: {
      transactionDate: toDbDate(date),
      category: { in: BOOKING_LEDGER_CATEGORIES },
      status: 'PAID',
    },
    _sum: { amount: true },
  });
  return agg._sum.amount ?? 0;
}

/** Total pendapatan booking LUNAS pada satu tanggal. */
export async function sumBookingRevenueByDate(date: string): Promise<number> {
  const agg = await prisma.transaction.aggregate({
    where: { transactionDate: toDbDate(date), category: { in: ['BOOKING_LAPANGAN', 'BOOKING_DP', 'BOOKING_SETTLEMENT'] } },
    _sum: { amount: true },
  });
  return agg._sum.amount ?? 0;
}

/** Jumlah transaksi booking lunas pada satu tanggal. */
export async function countBookingRevenueByDate(date: string): Promise<number> {
  return prisma.transaction.count({
    where: { transactionDate: toDbDate(date), category: { in: ['BOOKING_LAPANGAN', 'BOOKING_DP', 'BOOKING_SETTLEMENT'] } },
  });
}

/* ------------------------------------------------------------------ */
/* Sinkronisasi Google Sheets                                          */
/* ------------------------------------------------------------------ */

export interface SheetSyncRow {
  id: string;
  kind: 'REVENUE' | 'EXPENSE';
  tanggal: string;
  kategori: string;
  deskripsi: string;
  /** Pengeluaran dikirim sebagai nominal negatif (arus kas). */
  nominal: number;
  sumber: string;
  metode: string;
  status: string;
}

/** Baris ledger (pemasukan + pengeluaran) yang belum terkirim ke Sheets. */
export async function getPendingSheetSync(limit = 200): Promise<SheetSyncRow[]> {
  const [ledger, expenses] = await Promise.all([
    prisma.transaction.findMany({
      where: { syncedToSheets: false },
      orderBy: { createdAt: 'asc' },
      take: limit,
    }),
    prisma.expense.findMany({
      where: { syncedToSheets: false },
      orderBy: { createdAt: 'asc' },
      take: limit,
    }),
  ]);

  const revenueRows: SheetSyncRow[] = ledger.map((r) => ({
    id: r.id,
    kind: 'REVENUE',
    tanggal: fromDbDate(r.transactionDate),
    kategori: r.category,
    deskripsi: r.description,
    nominal: r.amount,
    sumber: r.source ?? 'ADMIN_MANUAL',
    metode: r.method ?? '-',
    status: r.status ?? '-',
  }));

  const expenseRows: SheetSyncRow[] = expenses.map((e) => ({
    id: e.id,
    kind: 'EXPENSE',
    tanggal: fromDbDate(e.expenseDate),
    kategori: `EXPENSE_${e.category}`,
    deskripsi: e.description,
    nominal: -e.amount,
    sumber: e.actorName ?? 'ADMIN_MANUAL',
    metode: e.method,
    status: e.status,
  }));

  return [...revenueRows, ...expenseRows].sort((a, b) => a.tanggal.localeCompare(b.tanggal));
}

/** Hitung baris yang menunggu sinkronisasi. */
export async function countPendingSheetSync(): Promise<{ revenue: number; expense: number }> {
  const [revenue, expense] = await Promise.all([
    prisma.transaction.count({ where: { syncedToSheets: false } }),
    prisma.expense.count({ where: { syncedToSheets: false } }),
  ]);
  return { revenue, expense };
}

/** Tandai baris berhasil dikirim agar tidak dobel saat retry. */
export async function markSheetSynced(
  revenueIds: string[],
  expenseIds: string[]
): Promise<void> {
  await Promise.all([
    revenueIds.length
      ? prisma.transaction.updateMany({
          where: { id: { in: revenueIds } },
          data: { syncedToSheets: true },
        })
      : Promise.resolve(),
    expenseIds.length
      ? prisma.expense.updateMany({
          where: { id: { in: expenseIds } },
          data: { syncedToSheets: true },
        })
      : Promise.resolve(),
  ]);
}

/** Tandai pendapatan eksternal + baris ledger-nya sudah terkirim ke Sheets. */
export async function markExternalRevenueSynced(externalRevenueId: string): Promise<void> {
  await Promise.all([
    prisma.externalRevenue.updateMany({
      where: { id: externalRevenueId },
      data: { syncedToSheets: true },
    }),
    prisma.transaction.updateMany({
      where: { externalRevenueId },
      data: { syncedToSheets: true },
    }),
  ]);
}

/** Tandai baris ledger booking sudah terkirim ke Sheets lewat webhook langsung. */
export async function markBookingLedgerSynced(bookingId: string): Promise<void> {
  await prisma.transaction.updateMany({
    where: { bookingId },
    data: { syncedToSheets: true },
  });
}
