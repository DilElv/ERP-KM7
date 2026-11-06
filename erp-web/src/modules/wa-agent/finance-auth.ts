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

export function isFinanceReporter(phone: string): boolean {
  const clean = normalizePhone(phone);
  if (!clean) return false;
  return REGISTERED_STAFF_PHONES.has(clean) || envFinancePhones().includes(clean);
}
