import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { csvToObjects } from '@/lib/csv';
import { recordAudit } from '@/lib/repo/audit.repo';

export const runtime = 'nodejs';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const STATUSES = new Set(['PRESENT', 'LATE', 'ABSENT']);

const pick = (row: Record<string, string>, ...keys: string[]) => {
  for (const key of keys) if (row[key] !== undefined && row[key] !== '') return row[key];
  return '';
};

const wibDate = (date: string, time: string) => new Date(`${date}T${time}:00+07:00`);

/**
 * POST /api/v1/hris/attendance/import
 * Kolom: employee_id/nama, tanggal, masuk, keluar, status, foto
 * Dipakai untuk migrasi data absensi historis (foto opsional).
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
      const tanggal = pick(row, 'tanggal', 'date', 'attendance_date');
      const masuk = pick(row, 'masuk', 'clock_in', 'jam_masuk');
      const keluar = pick(row, 'keluar', 'clock_out', 'jam_keluar');
      const statusRaw = (pick(row, 'status') || 'PRESENT').toUpperCase();
      const foto = pick(row, 'foto', 'photo_url', 'photo');

      if (!DATE_RE.test(tanggal)) {
        errors.push({ line, message: 'Tanggal harus YYYY-MM-DD.' });
        continue;
      }
      if (!TIME_RE.test(masuk)) {
        errors.push({ line, message: 'Jam masuk harus HH:MM.' });
        continue;
      }
      if (keluar && !TIME_RE.test(keluar)) {
        errors.push({ line, message: 'Jam keluar harus HH:MM.' });
        continue;
      }
      if (!STATUSES.has(statusRaw)) {
        errors.push({ line, message: 'Status harus PRESENT, LATE, atau ABSENT.' });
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

      const attendanceDate = new Date(`${tanggal}T00:00:00.000Z`);
      const shift = await prisma.shift.findFirst({
        where: { employeeId: employee.id, shiftDate: attendanceDate },
        select: { id: true },
      });
      const clockInAt = wibDate(tanggal, masuk);
      const clockOutAt = keluar ? wibDate(tanggal, keluar) : null;

      const existing = await prisma.attendance.findFirst({
        where: { employeeId: employee.id, attendanceDate },
        select: { id: true },
      });
      const data = {
        employeeId: employee.id,
        shiftId: shift?.id ?? null,
        attendanceDate,
        clockInAt,
        clockOutAt,
        clockInPhotoUrl: foto || 'IMPORTED',
        clockOutPhotoUrl: clockOutAt ? foto || 'IMPORTED' : null,
        status: statusRaw as 'PRESENT' | 'LATE' | 'ABSENT',
      };
      if (existing) {
        await prisma.attendance.update({ where: { id: existing.id }, data });
      } else {
        await prisma.attendance.create({ data });
      }
      imported += 1;
    }

    await recordAudit({
      action: 'ATTENDANCE_IMPORT',
      entity: 'attendance',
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
      message: `${imported} absensi diimpor${errors.length ? `, ${errors.length} baris gagal` : ''}.`,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
