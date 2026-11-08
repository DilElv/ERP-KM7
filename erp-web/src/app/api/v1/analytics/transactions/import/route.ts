import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { csvToObjects } from '@/lib/csv';
import { recordAudit } from '@/lib/repo/audit.repo';

export const runtime = 'nodejs';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const pick = (row: Record<string, string>, ...keys: string[]) => {
  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== '') return row[key];
  }
  return '';
};

const parseAmount = (raw: string) => {
  const cleaned = raw.replace(/[^0-9.-]/g, '');
  const value = Number(cleaned);
  return Number.isFinite(value) ? Math.round(value) : NaN;
};

/**
 * POST /api/v1/analytics/transactions/import
 * Body: multipart (field `file`) atau text/csv mentah.
 * Kolom: Tanggal,Kategori,Deskripsi,Nominal,Metode,Status,Sumber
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
    if (!text.trim()) {
      return NextResponse.json({ success: false, message: 'Isi CSV kosong.' }, { status: 400 });
    }

    const rows = csvToObjects(text);
    if (rows.length === 0) {
      return NextResponse.json({ success: false, message: 'Tidak ada baris data pada CSV.' }, { status: 400 });
    }

    const imported: string[] = [];
    const errors: Array<{ line: number; message: string }> = [];
    let line = 1;
    for (const row of rows) {
      line += 1;
      const tanggal = pick(row, 'tanggal', 'date', 'transaction_date');
      const kategori = pick(row, 'kategori', 'category').toUpperCase() || 'EXTERNAL_OTHERS';
      const deskripsi = pick(row, 'deskripsi', 'description', 'keterangan');
      const nominal = parseAmount(pick(row, 'nominal', 'amount', 'jumlah'));
      const metode = (pick(row, 'metode', 'method') || 'TUNAI').toUpperCase();
      const status = (pick(row, 'status') || 'PAID').toUpperCase();
      const sumber = pick(row, 'sumber', 'source') || 'IMPORT_CSV';

      if (!DATE_RE.test(tanggal)) {
        errors.push({ line, message: 'Tanggal harus YYYY-MM-DD.' });
        continue;
      }
      if (!deskripsi) {
        errors.push({ line, message: 'Deskripsi wajib diisi.' });
        continue;
      }
      if (!Number.isFinite(nominal) || nominal === 0) {
        errors.push({ line, message: 'Nominal tidak valid.' });
        continue;
      }

      const created = await prisma.transaction.create({
        data: {
          type: 'EXTERNAL_REVENUE',
          amount: nominal,
          description: deskripsi.slice(0, 300),
          category: kategori.includes('PARKIR') || kategori.includes('PARKING') ? 'EXTERNAL_PARKIR' : kategori,
          source: sumber,
          method: metode,
          status: status === 'VERIFIED' ? 'VERIFIED' : 'PAID',
          transactionDate: new Date(`${tanggal}T00:00:00.000Z`),
          syncedToSheets: false,
        },
      });
      imported.push(created.id);
    }

    const actor = await getActor(req);
    await recordAudit({
      action: 'TRANSACTION_IMPORT',
      entity: 'transaction',
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { imported: imported.length, errors: errors.length },
    });

    return NextResponse.json({
      success: true,
      imported: imported.length,
      errors,
      message: `${imported.length} transaksi diimpor${errors.length ? `, ${errors.length} baris gagal` : ''}.`,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
