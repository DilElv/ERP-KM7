import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { csvToObjects } from '@/lib/csv';
import { setShift } from '@/lib/repo/hris.repo';
import { recordAudit } from '@/lib/repo/audit.repo';

export const runtime = 'nodejs';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const pick = (row: Record<string, string>, ...keys: string[]) => {
  for (const key of keys) if (row[key] !== undefined && row[key] !== '') return row[key];
  return '';
};

/**
 * POST /api/v1/hris/shifts/import
 * Kolom: employee_id/nama, tanggal, mulai, selesai, catatan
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
      const employeeId = pick(row, 'employee_id', 'employeeid', 'id_karyawan');
      const nama = pick(row, 'nama', 'name', 'nama_karyawan');
      const tanggal = pick(row, 'tanggal', 'date', 'shift_date');
      const mulai = pick(row, 'mulai', 'start', 'start_time', 'jam_mulai');
      const selesai = pick(row, 'selesai', 'end', 'end_time', 'jam_selesai');
      const catatan = pick(row, 'catatan', 'notes', 'keterangan');

      if (!DATE_RE.test(tanggal)) {
        errors.push({ line, message: 'Tanggal harus YYYY-MM-DD.' });
        continue;
      }
      if (!TIME_RE.test(mulai) || !TIME_RE.test(selesai)) {
        errors.push({ line, message: 'Jam mulai/selesai harus HH:MM.' });
        continue;
      }

      let employee = employeeId
        ? await prisma.employee.findUnique({ where: { id: employeeId }, select: { id: true } })
        : null;
      if (!employee && nama) {
        employee = await prisma.employee.findFirst({
          where: { user: { fullName: { equals: nama, mode: 'insensitive' } } },
          select: { id: true },
        });
      }
      if (!employee) {
        errors.push({ line, message: `Karyawan tidak ditemukan (${employeeId || nama || '-'}).` });
        continue;
      }

      await setShift(employee.id, tanggal, mulai, selesai, catatan || undefined);
      imported += 1;
    }

    await recordAudit({
      action: 'SHIFT_IMPORT',
      entity: 'shift',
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
      message: `${imported} shift diimpor${errors.length ? `, ${errors.length} baris gagal` : ''}.`,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
