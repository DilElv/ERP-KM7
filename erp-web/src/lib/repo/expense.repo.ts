/**
 * Repositori Pengeluaran (tabel `expenses`) — PRD v2 §7.
 *
 * Pengeluaran dipisahkan dari `transactions` (uang masuk) agar laporan
 * pemasukan dan pengeluaran bisa direkonsiliasi tanpa double count.
 */

import { prisma } from '@/lib/prisma';
import { todayISO } from '@/lib/date';

const toDbDate = (dateStr: string) => new Date(`${dateStr}T00:00:00.000Z`);
const fromDbDate = (d: Date) => d.toISOString().slice(0, 10);

export interface ExpenseRecord {
  id: string;
  tanggal: string;
  kategori: string;
  deskripsi: string;
  nominal: number;
  metode: string;
  status: string;
  ledgerCode: string;
  aktor: string | null;
  bukti: string | null;
  createdAt: string;
}

type RawExpense = {
  id: string;
  category: string;
  description: string;
  amount: number;
  method: string;
  status: string;
  ledgerCode: string;
  actorName: string | null;
  proofUrl: string | null;
  expenseDate: Date;
  createdAt: Date;
};

const mapExpense = (r: RawExpense): ExpenseRecord => ({
  id: r.id,
  tanggal: fromDbDate(r.expenseDate),
  kategori: r.category,
  deskripsi: r.description,
  nominal: r.amount,
  metode: r.method,
  status: r.status,
  ledgerCode: r.ledgerCode ?? 'KAS_LAPANGAN',
  aktor: r.actorName,
  bukti: r.proofUrl,
  createdAt: r.createdAt.toISOString(),
});

export interface CreateExpenseInput {
  kategori: string;
  deskripsi: string;
  nominal: number;
  tanggal?: string;
  metode?: string;
  status?: string;
  ledgerCode?: string;
  aktorId?: string;
  aktorName?: string;
  bukti?: string;
  reportKey?: string;
}

export async function createExpense(input: CreateExpenseInput): Promise<ExpenseRecord> {
  const created = await prisma.expense.create({
    data: {
      category: input.kategori,
      description: input.deskripsi,
      amount: input.nominal,
      method: input.metode ?? 'TUNAI',
      status: input.status ?? 'VERIFIED',
      ledgerCode: input.ledgerCode === 'KAS_PARKIR' ? 'KAS_PARKIR' : 'KAS_LAPANGAN',
      actorId: input.aktorId ?? null,
      actorName: input.aktorName ?? null,
      proofUrl: input.bukti ?? null,
      reportKey: input.reportKey,
      expenseDate: toDbDate(input.tanggal ?? todayISO()),
    },
  });
  return mapExpense(created);
}

export async function getExpensesByDate(date: string): Promise<ExpenseRecord[]> {
  const rows = await prisma.expense.findMany({
    where: { expenseDate: toDbDate(date) },
    orderBy: { createdAt: 'desc' },
  });
  return rows.map(mapExpense);
}

export async function getExpensesInRange(
  startDate: string,
  endDate: string
): Promise<ExpenseRecord[]> {
  const rows = await prisma.expense.findMany({
    where: { expenseDate: { gte: toDbDate(startDate), lte: toDbDate(endDate) } },
    orderBy: [{ expenseDate: 'asc' }, { createdAt: 'asc' }],
  });
  return rows.map(mapExpense);
}

/** Total pengeluaran terverifikasi pada satu tanggal. */
export async function sumExpensesByDate(date: string): Promise<number> {
  const agg = await prisma.expense.aggregate({
    where: { expenseDate: toDbDate(date), status: 'VERIFIED' },
    _sum: { amount: true },
  });
  return agg._sum.amount ?? 0;
}

export async function deleteExpense(id: string): Promise<boolean> {
  const res = await prisma.expense.deleteMany({ where: { id } });
  return res.count > 0;
}

/** Koreksi pengeluaran yang sudah tercatat (nominal, kategori, dsb). */
export async function updateExpense(
  id: string,
  input: Partial<CreateExpenseInput>
): Promise<ExpenseRecord | null> {
  const existing = await prisma.expense.findUnique({ where: { id } });
  if (!existing) return null;
  const updated = await prisma.expense.update({
    where: { id },
    data: {
      ...(input.kategori ? { category: input.kategori } : {}),
      ...(input.deskripsi ? { description: input.deskripsi } : {}),
      ...(typeof input.nominal === 'number' ? { amount: input.nominal } : {}),
      ...(input.metode ? { method: input.metode } : {}),
      ...(input.status ? { status: input.status } : {}),
      ...(input.ledgerCode
        ? { ledgerCode: input.ledgerCode === 'KAS_PARKIR' ? 'KAS_PARKIR' : 'KAS_LAPANGAN' }
        : {}),
      ...(input.bukti ? { proofUrl: input.bukti } : {}),
      ...(input.tanggal ? { expenseDate: toDbDate(input.tanggal) } : {}),
      // Perubahan nominal/kategori membuat baris harus disinkronkan ulang.
      syncedToSheets: false,
    },
  });
  return mapExpense(updated);
}
