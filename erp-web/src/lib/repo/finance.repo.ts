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
  reportKey?: string;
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
      reportKey: input.reportKey,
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
/* Dua buku kas: Kas Parkir & Kas Lapangan                              */
/* ------------------------------------------------------------------ */

export type CashLedgerCode = 'KAS_PARKIR' | 'KAS_LAPANGAN';

export interface CashLedgerDefinition {
  /** ID stabil yang juga dipakai di payload Sheets. */
  id: CashLedgerCode;
  name: string;
  /** Nama tab pada spreadsheet Google Sheets. */
  sheetTab: string;
  description: string;
}

export const CASH_LEDGERS: Record<CashLedgerCode, CashLedgerDefinition> = {
  KAS_PARKIR: {
    id: 'KAS_PARKIR',
    name: 'Kas Parkir',
    sheetTab: 'Kas Parkir',
    description: 'Seluruh penerimaan parkir.',
  },
  KAS_LAPANGAN: {
    id: 'KAS_LAPANGAN',
    name: 'Kas Lapangan',
    sheetTab: 'Kas Lapangan',
    description: 'Pendapatan sewa lapangan dan kas operasional lapangan.',
  },
};

/**
 * Tentukan buku kas dari kategori ledger / tipe pendapatan.
 * Parkir selalu masuk Kas Parkir; selain itu Kas Lapangan.
 */
export function resolveCashLedger(input: { category?: string | null; type?: string | null }): CashLedgerCode {
  const haystack = `${input.category ?? ''} ${input.type ?? ''}`.toUpperCase();
  // Data historis memakai dua ejaan: "PARKIR" (Indonesia) dan "PARKING" (kategori lama/WA).
  return haystack.includes('PARKIR') || haystack.includes('PARKING') ? 'KAS_PARKIR' : 'KAS_LAPANGAN';
}

export interface CashLedgerSummary {
  ledgerId: CashLedgerCode;
  name: string;
  sheetTab: string;
  income: number;
  expense: number;
  transferIn: number;
  transferOut: number;
  net: number;
  transactions: number;
}

/** Ringkasan saldo per buku kas dalam rentang tanggal. */
export async function getCashLedgerSummary(
  startDate: string,
  endDate: string
): Promise<CashLedgerSummary[]> {
  const [ledger, expenses, transfers] = await Promise.all([
    prisma.transaction.findMany({
      where: { transactionDate: { gte: toDbDate(startDate), lte: toDbDate(endDate) } },
      select: { category: true, amount: true },
    }),
    prisma.expense.findMany({
      where: { expenseDate: { gte: toDbDate(startDate), lte: toDbDate(endDate) } },
      select: { amount: true, ledgerCode: true },
    }),
    prisma.cashLedgerTransfer.findMany({
      where: { transferDate: { gte: toDbDate(startDate), lte: toDbDate(endDate) } },
      select: { fromLedger: true, toLedger: true, amount: true },
    }),
  ]);

  const summary: Record<CashLedgerCode, CashLedgerSummary> = {
    KAS_PARKIR: { ledgerId: 'KAS_PARKIR', name: CASH_LEDGERS.KAS_PARKIR.name, sheetTab: CASH_LEDGERS.KAS_PARKIR.sheetTab, income: 0, expense: 0, transferIn: 0, transferOut: 0, net: 0, transactions: 0 },
    KAS_LAPANGAN: { ledgerId: 'KAS_LAPANGAN', name: CASH_LEDGERS.KAS_LAPANGAN.name, sheetTab: CASH_LEDGERS.KAS_LAPANGAN.sheetTab, income: 0, expense: 0, transferIn: 0, transferOut: 0, net: 0, transactions: 0 },
  };

  for (const row of ledger) {
    const code = resolveCashLedger({ category: row.category });
    summary[code].income += row.amount;
    summary[code].transactions += 1;
  }

  // Pengeluaran mengikuti buku kas yang dipilih (default Kas Lapangan).
  for (const row of expenses) {
    const code: CashLedgerCode = row.ledgerCode === 'KAS_PARKIR' ? 'KAS_PARKIR' : 'KAS_LAPANGAN';
    summary[code].expense += row.amount;
    summary[code].transactions += 1;
  }

  for (const row of transfers) {
    const from: CashLedgerCode = row.fromLedger === 'KAS_PARKIR' ? 'KAS_PARKIR' : 'KAS_LAPANGAN';
    const to: CashLedgerCode = row.toLedger === 'KAS_PARKIR' ? 'KAS_PARKIR' : 'KAS_LAPANGAN';
    if (from === to) continue;
    summary[from].transferOut += row.amount;
    summary[to].transferIn += row.amount;
    summary[from].transactions += 1;
    summary[to].transactions += 1;
  }

  return Object.values(summary).map((item) => ({
    ...item,
    net: item.income - item.expense + item.transferIn - item.transferOut,
  }));
}

/* ------------------------------------------------------------------ */
/* Sinkronisasi Google Sheets                                          */
/* ------------------------------------------------------------------ */

export interface SheetSyncRow {
  id: string;
  /** ID transaksi sumber di database (single source of truth). */
  transactionId: string;
  kind: 'REVENUE' | 'EXPENSE';
  ledgerId: CashLedgerCode;
  ledgerName: string;
  cashLedger: CashLedgerCode;
  /** Tab tujuan pada spreadsheet. */
  sheetTab: string;
  /** Referensi booking/external revenue bila ada. */
  referenceId: string | null;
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

  const revenueRows: SheetSyncRow[] = ledger.map((r) => {
    const code = resolveCashLedger({ category: r.category, type: r.type });
    return {
      id: r.id,
      transactionId: r.id,
      kind: 'REVENUE',
      ledgerId: code,
      ledgerName: CASH_LEDGERS[code].name,
      cashLedger: code,
      sheetTab: CASH_LEDGERS[code].sheetTab,
      referenceId: r.bookingId ?? r.externalRevenueId ?? null,
      tanggal: fromDbDate(r.transactionDate),
      kategori: r.category,
      deskripsi: r.description,
      nominal: r.amount,
      sumber: r.source ?? 'ADMIN_MANUAL',
      metode: r.method ?? '-',
      status: r.status ?? '-',
    };
  });

  const expenseRows: SheetSyncRow[] = expenses.map((e) => {
    const code: CashLedgerCode = e.ledgerCode === 'KAS_PARKIR' ? 'KAS_PARKIR' : 'KAS_LAPANGAN';
    return {
      id: e.id,
      transactionId: e.id,
      kind: 'EXPENSE',
      ledgerId: code,
      ledgerName: CASH_LEDGERS[code].name,
      cashLedger: code,
      sheetTab: CASH_LEDGERS[code].sheetTab,
      referenceId: null,
      tanggal: fromDbDate(e.expenseDate),
      kategori: `EXPENSE_${e.category}`,
      deskripsi: e.description,
      nominal: -e.amount,
      sumber: e.actorName ?? 'ADMIN_MANUAL',
      metode: e.method,
      status: e.status,
    };
  });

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

/* ------------------------------------------------------------------ */
/* Transfer antar buku kas                                             */
/* ------------------------------------------------------------------ */

export interface LedgerTransferView {
  id: string;
  fromLedger: CashLedgerCode;
  toLedger: CashLedgerCode;
  amount: number;
  description: string;
  transferDate: string;
  actorName: string | null;
  createdAt: string;
}

export async function listLedgerTransfers(startDate: string, endDate: string): Promise<LedgerTransferView[]> {
  const rows = await prisma.cashLedgerTransfer.findMany({
    where: { transferDate: { gte: toDbDate(startDate), lte: toDbDate(endDate) } },
    orderBy: [{ transferDate: 'desc' }, { createdAt: 'desc' }],
  });
  return rows.map((row) => ({
    id: row.id,
    fromLedger: row.fromLedger === 'KAS_PARKIR' ? 'KAS_PARKIR' : 'KAS_LAPANGAN',
    toLedger: row.toLedger === 'KAS_PARKIR' ? 'KAS_PARKIR' : 'KAS_LAPANGAN',
    amount: row.amount,
    description: row.description,
    transferDate: fromDbDate(row.transferDate),
    actorName: row.actorName,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function createLedgerTransfer(input: {
  fromLedger: CashLedgerCode;
  toLedger: CashLedgerCode;
  amount: number;
  description: string;
  transferDate?: string;
  actorId?: string;
  actorName?: string;
}): Promise<LedgerTransferView> {
  if (input.fromLedger === input.toLedger) throw new Error('Buku kas asal dan tujuan harus berbeda.');
  if (!Number.isFinite(input.amount) || input.amount <= 0) throw new Error('Nominal transfer harus lebih dari 0.');
  const row = await prisma.cashLedgerTransfer.create({
    data: {
      fromLedger: input.fromLedger,
      toLedger: input.toLedger,
      amount: Math.round(input.amount),
      description: input.description.slice(0, 300),
      transferDate: toDbDate(input.transferDate ?? todayISO()),
      actorId: input.actorId ?? null,
      actorName: input.actorName ?? null,
    },
  });
  return {
    id: row.id,
    fromLedger: row.fromLedger === 'KAS_PARKIR' ? 'KAS_PARKIR' : 'KAS_LAPANGAN',
    toLedger: row.toLedger === 'KAS_PARKIR' ? 'KAS_PARKIR' : 'KAS_LAPANGAN',
    amount: row.amount,
    description: row.description,
    transferDate: fromDbDate(row.transferDate),
    actorName: row.actorName,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function deleteLedgerTransfer(id: string): Promise<boolean> {
  const res = await prisma.cashLedgerTransfer.deleteMany({ where: { id } });
  return res.count > 0;
}

/* ------------------------------------------------------------------ */
/* Saldo awal, tutup buku & tren harian                                */
/* ------------------------------------------------------------------ */

/** Total saldo berjalan satu buku kas sebelum tanggal tertentu. */
export async function getLedgerOpeningBalance(
  ledgerId: CashLedgerCode,
  date: string
): Promise<number> {
  const boundary = toDbDate(date);
  const [ledger, expenses, transfers] = await Promise.all([
    prisma.transaction.findMany({
      where: { transactionDate: { lt: boundary } },
      select: { category: true, amount: true },
    }),
    prisma.expense.findMany({
      where: { expenseDate: { lt: boundary }, ledgerCode: ledgerId },
      select: { amount: true },
    }),
    prisma.cashLedgerTransfer.findMany({
      where: { transferDate: { lt: boundary } },
      select: { fromLedger: true, toLedger: true, amount: true },
    }),
  ]);

  let balance = 0;
  for (const row of ledger) {
    if (resolveCashLedger({ category: row.category }) === ledgerId) balance += row.amount;
  }
  for (const row of expenses) balance -= row.amount;
  for (const row of transfers) {
    if (row.toLedger === ledgerId) balance += row.amount;
    if (row.fromLedger === ledgerId) balance -= row.amount;
  }
  return balance;
}

export interface LedgerClosingView {
  id: string;
  ledgerId: CashLedgerCode;
  closingDate: string;
  openingBalance: number;
  totalIncome: number;
  totalExpense: number;
  totalTransferIn: number;
  totalTransferOut: number;
  closingBalance: number;
  note: string | null;
  closedByName: string | null;
  createdAt: string;
}

const mapClosing = (row: {
  id: string;
  ledgerId: string;
  closingDate: Date;
  openingBalance: number;
  totalIncome: number;
  totalExpense: number;
  totalTransferIn: number;
  totalTransferOut: number;
  closingBalance: number;
  note: string | null;
  closedByName: string | null;
  createdAt: Date;
}): LedgerClosingView => ({
  id: row.id,
  ledgerId: row.ledgerId === 'KAS_PARKIR' ? 'KAS_PARKIR' : 'KAS_LAPANGAN',
  closingDate: fromDbDate(row.closingDate),
  openingBalance: row.openingBalance,
  totalIncome: row.totalIncome,
  totalExpense: row.totalExpense,
  totalTransferIn: row.totalTransferIn,
  totalTransferOut: row.totalTransferOut,
  closingBalance: row.closingBalance,
  note: row.note,
  closedByName: row.closedByName,
  createdAt: row.createdAt.toISOString(),
});

export async function listLedgerClosings(startDate: string, endDate: string): Promise<LedgerClosingView[]> {
  const rows = await prisma.cashLedgerClosing.findMany({
    where: { closingDate: { gte: toDbDate(startDate), lte: toDbDate(endDate) } },
    orderBy: [{ closingDate: 'desc' }, { ledgerId: 'asc' }],
  });
  return rows.map(mapClosing);
}

export async function closeLedgerDay(input: {
  ledgerId: CashLedgerCode;
  date: string;
  note?: string;
  actorId?: string;
  actorName?: string;
}): Promise<LedgerClosingView> {
  const existing = await prisma.cashLedgerClosing.findUnique({
    where: { ledgerId_closingDate: { ledgerId: input.ledgerId, closingDate: toDbDate(input.date) } },
  });
  if (existing) throw new Error('Buku kas tanggal ini sudah ditutup. Buka kembali bila perlu koreksi.');

  const [summary, opening] = await Promise.all([
    getCashLedgerSummary(input.date, input.date),
    getLedgerOpeningBalance(input.ledgerId, input.date),
  ]);
  const day = summary.find((row) => row.ledgerId === input.ledgerId);
  if (!day) throw new Error('Buku kas tidak ditemukan.');
  const closingBalance = opening + day.income - day.expense + day.transferIn - day.transferOut;

  const row = await prisma.cashLedgerClosing.create({
    data: {
      ledgerId: input.ledgerId,
      closingDate: toDbDate(input.date),
      openingBalance: opening,
      totalIncome: day.income,
      totalExpense: day.expense,
      totalTransferIn: day.transferIn,
      totalTransferOut: day.transferOut,
      closingBalance,
      note: input.note?.slice(0, 500) || null,
      closedById: input.actorId ?? null,
      closedByName: input.actorName ?? null,
    },
  });
  return mapClosing(row);
}

export async function reopenLedgerDay(ledgerId: CashLedgerCode, date: string): Promise<boolean> {
  const res = await prisma.cashLedgerClosing.deleteMany({
    where: { ledgerId, closingDate: toDbDate(date) },
  });
  return res.count > 0;
}

export interface LedgerTrendPoint {
  date: string;
  KAS_PARKIR: { income: number; expense: number; net: number };
  KAS_LAPANGAN: { income: number; expense: number; net: number };
}

/** Tren harian per buku kas untuk grafik dashboard. */
export async function getCashLedgerTrend(startDate: string, endDate: string): Promise<LedgerTrendPoint[]> {
  const [ledger, expenses, transfers] = await Promise.all([
    prisma.transaction.findMany({
      where: { transactionDate: { gte: toDbDate(startDate), lte: toDbDate(endDate) } },
      select: { category: true, amount: true, transactionDate: true },
    }),
    prisma.expense.findMany({
      where: { expenseDate: { gte: toDbDate(startDate), lte: toDbDate(endDate) } },
      select: { amount: true, ledgerCode: true, expenseDate: true },
    }),
    prisma.cashLedgerTransfer.findMany({
      where: { transferDate: { gte: toDbDate(startDate), lte: toDbDate(endDate) } },
      select: { amount: true, fromLedger: true, toLedger: true, transferDate: true },
    }),
  ]);

  const points = new Map<string, LedgerTrendPoint>();
  const cursor = new Date(`${startDate}T00:00:00.000Z`);
  const end = new Date(`${endDate}T00:00:00.000Z`);
  while (cursor <= end) {
    const key = cursor.toISOString().slice(0, 10);
    points.set(key, {
      date: key,
      KAS_PARKIR: { income: 0, expense: 0, net: 0 },
      KAS_LAPANGAN: { income: 0, expense: 0, net: 0 },
    });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  for (const row of ledger) {
    const key = fromDbDate(row.transactionDate);
    const point = points.get(key);
    if (!point) continue;
    point[resolveCashLedger({ category: row.category })].income += row.amount;
  }
  for (const row of expenses) {
    const key = fromDbDate(row.expenseDate);
    const point = points.get(key);
    if (!point) continue;
    point[row.ledgerCode === 'KAS_PARKIR' ? 'KAS_PARKIR' : 'KAS_LAPANGAN'].expense += row.amount;
  }
  for (const row of transfers) {
    const key = fromDbDate(row.transferDate);
    const point = points.get(key);
    if (!point) continue;
    const from = row.fromLedger === 'KAS_PARKIR' ? 'KAS_PARKIR' : 'KAS_LAPANGAN';
    const to = row.toLedger === 'KAS_PARKIR' ? 'KAS_PARKIR' : 'KAS_LAPANGAN';
    point[from].net -= row.amount;
    point[to].net += row.amount;
  }

  return Array.from(points.values()).map((point) => ({
    ...point,
    KAS_PARKIR: {
      ...point.KAS_PARKIR,
      net: point.KAS_PARKIR.income - point.KAS_PARKIR.expense + point.KAS_PARKIR.net,
    },
    KAS_LAPANGAN: {
      ...point.KAS_LAPANGAN,
      net: point.KAS_LAPANGAN.income - point.KAS_LAPANGAN.expense + point.KAS_LAPANGAN.net,
    },
  }));
}
