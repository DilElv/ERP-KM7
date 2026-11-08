import { prisma } from '@/lib/prisma';
import { todayISO } from '@/lib/date';

const toDbDate = (dateStr: string) => new Date(`${dateStr}T00:00:00.000Z`);

export interface PayrollView {
  id: string;
  employeeId: string;
  employeeName: string;
  position: string;
  period: string;
  baseSalary: number;
  allowance: number;
  deduction: number;
  bpjsKesehatan: number;
  bpjsKetenagakerjaan: number;
  taxPph21: number;
  workDays: number;
  ledgerCode: 'KAS_PARKIR' | 'KAS_LAPANGAN';
  netAmount: number;
  status: 'PENDING' | 'PAID';
  paidAt: string | null;
  note: string | null;
  expenseId: string | null;
}

type RawPayroll = {
  id: string;
  employeeId: string;
  period: string;
  baseSalary: number;
  allowance: number;
  deduction: number;
  bpjsKesehatan: number;
  bpjsKetenagakerjaan: number;
  taxPph21: number;
  workDays: number;
  ledgerCode: string;
  netAmount: number;
  status: string;
  paidAt: Date | null;
  note: string | null;
  expenseId: string | null;
  employee: { position: string; user: { fullName: string } };
};

const mapPayroll = (row: RawPayroll): PayrollView => ({
  id: row.id,
  employeeId: row.employeeId,
  employeeName: row.employee.user.fullName,
  position: row.employee.position,
  period: row.period,
  baseSalary: row.baseSalary,
  allowance: row.allowance,
  deduction: row.deduction,
  bpjsKesehatan: row.bpjsKesehatan ?? 0,
  bpjsKetenagakerjaan: row.bpjsKetenagakerjaan ?? 0,
  taxPph21: row.taxPph21 ?? 0,
  workDays: row.workDays ?? 0,
  ledgerCode: row.ledgerCode === 'KAS_PARKIR' ? 'KAS_PARKIR' : 'KAS_LAPANGAN',
  netAmount: row.netAmount,
  status: row.status === 'PAID' ? 'PAID' : 'PENDING',
  paidAt: row.paidAt?.toISOString() ?? null,
  note: row.note,
  expenseId: row.expenseId,
});

const payrollInclude = {
  employee: { select: { position: true, user: { select: { fullName: true } } } },
} as const;

export async function listPayrolls(period: string, employeeId?: string): Promise<PayrollView[]> {
  const rows = await prisma.payroll.findMany({
    where: { period, ...(employeeId ? { employeeId } : {}) },
    include: payrollInclude,
    orderBy: { employee: { user: { fullName: 'asc' } } },
  });
  return rows.map(mapPayroll);
}

export interface CreatePayrollInput {
  employeeId: string;
  period: string;
  baseSalary: number;
  allowance?: number;
  deduction?: number;
  bpjsKesehatan?: number;
  bpjsKetenagakerjaan?: number;
  taxPph21?: number;
  workDays?: number;
  ledgerCode?: 'KAS_PARKIR' | 'KAS_LAPANGAN';
  note?: string;
  createdBy?: string;
}

const computeNet = (input: {
  baseSalary: number;
  allowance: number;
  deduction: number;
  bpjsKesehatan: number;
  bpjsKetenagakerjaan: number;
  taxPph21: number;
}) =>
  Math.max(
    input.baseSalary +
      input.allowance -
      (input.deduction + input.bpjsKesehatan + input.bpjsKetenagakerjaan + input.taxPph21),
    0
  );

export async function createPayroll(input: CreatePayrollInput): Promise<PayrollView> {
  const components = {
    baseSalary: input.baseSalary,
    allowance: input.allowance ?? 0,
    deduction: input.deduction ?? 0,
    bpjsKesehatan: input.bpjsKesehatan ?? 0,
    bpjsKetenagakerjaan: input.bpjsKetenagakerjaan ?? 0,
    taxPph21: input.taxPph21 ?? 0,
  };
  const row = await prisma.payroll.create({
    data: {
      employeeId: input.employeeId,
      period: input.period,
      ...components,
      workDays: input.workDays ?? 0,
      ledgerCode: input.ledgerCode === 'KAS_PARKIR' ? 'KAS_PARKIR' : 'KAS_LAPANGAN',
      netAmount: computeNet(components),
      note: input.note?.slice(0, 500) || null,
      createdBy: input.createdBy ?? null,
    },
    include: payrollInclude,
  });
  return mapPayroll(row);
}

export interface UpdatePayrollInput {
  baseSalary?: number;
  allowance?: number;
  deduction?: number;
  bpjsKesehatan?: number;
  bpjsKetenagakerjaan?: number;
  taxPph21?: number;
  workDays?: number;
  ledgerCode?: 'KAS_PARKIR' | 'KAS_LAPANGAN';
  note?: string;
  status?: 'PENDING' | 'PAID';
}

/**
 * Ubah data payroll. Saat ditandai PAID, biaya gaji otomatis dicatat sebagai
 * Expense GAJI agar arus kas Kas Lapangan ikut terbarui. Saat dibatalkan,
 * expense otomatis dihapus kembali.
 */
export async function updatePayroll(
  id: string,
  patch: UpdatePayrollInput,
  actor: { name: string }
): Promise<PayrollView | null> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.payroll.findUnique({
      where: { id },
      include: { employee: { select: { user: { select: { fullName: true } } } } },
    });
    if (!existing) return null;

    const baseSalary = patch.baseSalary ?? existing.baseSalary;
    const allowance = patch.allowance ?? existing.allowance;
    const deduction = patch.deduction ?? existing.deduction;
    const bpjsKesehatan = patch.bpjsKesehatan ?? existing.bpjsKesehatan;
    const bpjsKetenagakerjaan = patch.bpjsKetenagakerjaan ?? existing.bpjsKetenagakerjaan;
    const taxPph21 = patch.taxPph21 ?? existing.taxPph21;
    const workDays = patch.workDays ?? existing.workDays;
    const ledgerCode = patch.ledgerCode ?? (existing.ledgerCode === 'KAS_PARKIR' ? 'KAS_PARKIR' : 'KAS_LAPANGAN');
    const netAmount = computeNet({ baseSalary, allowance, deduction, bpjsKesehatan, bpjsKetenagakerjaan, taxPph21 });
    const nextStatus = patch.status ?? (existing.status as 'PENDING' | 'PAID');

    let expenseId = existing.expenseId;
    if (nextStatus === 'PAID' && existing.status !== 'PAID') {
      const expense = await tx.expense.create({
        data: {
          category: 'GAJI',
          description: `Gaji ${existing.period} · ${existing.employee.user.fullName}`,
          amount: netAmount,
          method: 'TRANSFER',
          status: 'VERIFIED',
          ledgerCode,
          actorName: actor.name,
          expenseDate: toDbDate(todayISO()),
          syncedToSheets: false,
        },
      });
      expenseId = expense.id;
    } else if (nextStatus === 'PAID' && expenseId) {
      // Nominal berubah setelah dibayar → sesuaikan expense terkait.
      await tx.expense.updateMany({
        where: { id: expenseId },
        data: { amount: netAmount, ledgerCode, syncedToSheets: false },
      });
    }

    if (nextStatus === 'PENDING' && existing.status === 'PAID' && expenseId) {
      await tx.expense.deleteMany({ where: { id: expenseId } });
      expenseId = null;
    }

    const row = await tx.payroll.update({
      where: { id },
      data: {
        baseSalary,
        allowance,
        deduction,
        bpjsKesehatan,
        bpjsKetenagakerjaan,
        taxPph21,
        workDays,
        ledgerCode,
        netAmount,
        note: patch.note?.slice(0, 500) ?? existing.note,
        status: nextStatus,
        paidAt: nextStatus === 'PAID' ? existing.paidAt ?? new Date() : null,
        expenseId,
      },
      include: payrollInclude,
    });
    return mapPayroll(row);
  });
}

export async function deletePayroll(id: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.payroll.findUnique({ where: { id } });
    if (!existing) return false;
    if (existing.expenseId) {
      await tx.expense.deleteMany({ where: { id: existing.expenseId } });
    }
    await tx.payroll.delete({ where: { id } });
    return true;
  });
}
