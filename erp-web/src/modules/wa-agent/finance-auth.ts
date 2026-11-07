/**
 * Otorisasi agen WhatsApp untuk perintah keuangan (PRD v2 §2).
 *
 * Nomor yang boleh mencatat pendapatan parkir:
 *  - staf resmi di `REGISTERED_STAFF_PHONES`, dan
 *  - nomor tambahan dari env `WA_FINANCE_PHONES` (dipisah koma).
 *
 * Semua nomor dinormalisasi ke format 62xxxxxxxxxx agar `0812...`,
 * `+62 812-...`, dan `62812...` dianggap sama.
 */

import { REGISTERED_STAFF_PHONES } from '@/lib/mock-data';
import { prisma } from '@/lib/prisma';

export function normalizePhone(phone: string): string {
  const digits = String(phone ?? '').replace(/[^0-9]/g, '');
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

function envFinancePhones(): string[] {
  const raw = process.env.WA_FINANCE_PHONES ?? '';
  return raw
    .split(/[,\s;]+/)
    .map((p) => normalizePhone(p))
    .filter(Boolean);
}

export async function isFinanceReporter(phone: string): Promise<boolean> {
  const clean = normalizePhone(phone);
  if (!clean) return false;
  if (REGISTERED_STAFF_PHONES.has(clean) || envFinancePhones().includes(clean)) return true;

  // Karyawan yang didaftarkan Admin lewat menu HRIS otomatis boleh mencatat
  // pendapatan parkir selama akun dan data karyawannya masih aktif.
  const employee = await prisma.user.findFirst({
    where: {
      phone: clean,
      isActive: true,
      role: 'EMPLOYEE',
      employee: { is: { isActive: true } },
    },
    select: { id: true },
  });
  return Boolean(employee);
}
