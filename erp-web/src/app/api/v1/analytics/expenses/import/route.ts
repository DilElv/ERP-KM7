import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { csvToObjects } from '@/lib/csv';
import { createExpense } from '@/lib/repo/expense.repo';
import { recordAudit } from '@/lib/repo/audit.repo';

export const runtime = 'nodejs';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CATEGORIES = new Set(['OPERASIONAL', 'GAJI', 'LISTRIK', 'PERAWATAN', 'LAINNYA']);

const pick = (row: Record<string, string>, ...keys: string[]) => {
  for (const key of keys) if (row[key] !== undefined && row[key] !== '') return row[key];
  return '';
};
const parseAmount = (raw: string) => {
  const value = Number(raw.replace(/[^0-9.-]/g, ''));
  return Number.isFinite(value) ? Math.round(value) : NaN;
};

/**
 * POST /api/v1/analytics/expenses/import
 * Kolom: Tanggal,Kategori,Deskripsi,Nominal,Metode,Ledger,Status
 */
export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    let text = '';
    const contentType = req.headers.get('content-type') ?? '';
    if (contentType.includes('multipart/form-data')) {
      const form = await req.formData();
      const file = form.get('file');
      if (!file || typeof file === 'string') {
        return NextResponse.json({ success: false, message: 'Berkas CSV wajib diunggah.' }, { status: 400 });
      }
      text = await file.text();
    } else {
      text = await req.text();
    }
    const rows = csvToObjects(text);
    if (rows.length === 0) {
      return NextResponse.json({ success: false, message: 'Tidak ada baris data pada CSV.' }, { status: 400 });
    }

    const actor = await getActor(req);
    let imported = 0;
    const errors: Array<{ line: number; message: string }> = [];
    let line = 1;

    for (const row of rows) {
      line += 1;
      const tanggal = pick(row, 'tanggal', 'date', 'expense_date');
      const kategori = (pick(row, 'kategori', 'category') || 'OPERASIONAL').toUpperCase();
      const deskripsi = pick(row, 'deskripsi', 'description', 'keterangan');
      const nominal = parseAmount(pick(row, 'nominal', 'amount', 'jumlah'));
      const metode = (pick(row, 'metode', 'method') || 'TUNAI').toUpperCase();
      const ledger = (pick(row, 'ledger', 'buku_kas', 'ledger_code') || 'KAS_LAPANGAN').toUpperCase();
      const status = (pick(row, 'status') || 'VERIFIED').toUpperCase();

      if (!DATE_RE.test(tanggal)) {
        errors.push({ line, message: 'Tanggal harus YYYY-MM-DD.' });
        continue;
      }
      if (!CATEGORIES.has(kategori)) {
        errors.push({ line, message: `Kategori tidak valid: ${kategori}.` });
        continue;
      }
      if (!deskripsi) {
        errors.push({ line, message: 'Deskripsi wajib diisi.' });
        continue;
      }
      if (!Number.isFinite(nominal) || nominal <= 0) {
        errors.push({ line, message: 'Nominal harus lebih dari 0.' });
        continue;
      }

      await createExpense({
        kategori,
        deskripsi,
        nominal,
        tanggal,
        metode,
        status: status === 'PENDING' ? 'PENDING' : 'VERIFIED',
        ledgerCode: ledger === 'KAS_PARKIR' ? 'KAS_PARKIR' : 'KAS_LAPANGAN',
        aktorName: actor.name,
      });
      imported += 1;
    }

    await recordAudit({
      action: 'EXPENSE_IMPORT',
      entity: 'expense',
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { imported, errors: errors.length },
    });

    return NextResponse.json({
      success: true,
      imported,
      errors,
      message: `${imported} pengeluaran diimpor${errors.length ? `, ${errors.length} baris gagal` : ''}.`,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
