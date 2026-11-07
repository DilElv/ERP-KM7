import { NextResponse } from 'next/server';
import { requireAdminAccess } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { buildShiftScheduleWorkbook } from '@/lib/export/excel';
import { buildTablePdf } from '@/lib/export/pdf';
import { fileResponse, PDF_MIME, XLSX_MIME } from '@/lib/export/response';
import {
  dateInMonth,
  daysInMonth,
  roleLabel,
  scheduleRoleForPosition,
} from '@/lib/hris-schedule';

export const runtime = 'nodejs';

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const toDbDate = (date: string) => new Date(`${date}T00:00:00.000Z`);
const fromDbDate = (date: Date) => date.toISOString().slice(0, 10);

/**
 * GET /api/v1/hris/shifts/export?month=YYYY-MM&format=xlsx|pdf
 * Unduh jadwal shift bulanan (admin only).
 */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const month = searchParams.get('month') ?? new Date().toISOString().slice(0, 7);
  const format = (searchParams.get('format') ?? 'xlsx').toLowerCase();
  if (!MONTH_RE.test(month)) {
    return NextResponse.json({ success: false, message: 'Format bulan harus YYYY-MM.' }, { status: 400 });
  }

  const totalDays = daysInMonth(month);
  const from = toDbDate(dateInMonth(month, 1));
  const to = toDbDate(dateInMonth(month, totalDays));

  try {
    const [employees, shifts] = await Promise.all([
      prisma.employee.findMany({
        where: { isActive: true },
        include: { user: { select: { fullName: true } } },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.shift.findMany({
        where: { shiftDate: { gte: from, lte: to } },
        orderBy: { shiftDate: 'asc' },
      }),
    ]);

    const shiftMap = new Map<string, (typeof shifts)[number]>();
    for (const shift of shifts) {
      shiftMap.set(`${shift.employeeId}:${fromDbDate(shift.shiftDate)}`, shift);
    }

    const rows: Array<{
      date: string;
      role: string;
      nama: string;
      shift: string;
      time: string;
    }> = [];

    for (const employee of employees) {
      const role = scheduleRoleForPosition(employee.position);
      if (!role) continue;
      const label = roleLabel(role);
      for (let day = 1; day <= totalDays; day += 1) {
        const date = dateInMonth(month, day);
        const shift = shiftMap.get(`${employee.id}:${date}`);
        const name = employee.user.fullName;
        if (!shift) {
          rows.push({ date, role: label, nama: name, shift: 'Libur', time: '-' });
          continue;
        }
        const shiftLabel = shift.notes?.split('·')[0]?.trim() || 'Shift';
        rows.push({
          date,
          role: label,
          nama: name,
          shift: shiftLabel,
          time: `${shift.startTime}–${shift.endTime}`,
        });
      }
    }

    rows.sort((a, b) =>
      a.date.localeCompare(b.date) || a.role.localeCompare(b.role) || a.nama.localeCompare(b.nama)
    );

    if (format === 'pdf') {
      const employeeCount = new Set(rows.map((row) => `${row.role}:${row.nama}`)).size;
      const pdf = await buildTablePdf({
        title: 'Jadwal Shift Karyawan — KM7 Minisoccer',
        subtitle: `Bulan ${month} · ${employeeCount} karyawan`,
        columns: [
          { header: 'Tanggal', width: 80 },
          { header: 'Label', width: 120 },
          { header: 'Nama', width: 180 },
          { header: 'Shift', width: 100 },
          { header: 'Jam', width: 100 },
        ],
        rows: rows.map((row) => [row.date, row.role, row.nama, row.shift, row.time]),
        footerNote: 'Dibuat otomatis oleh ERP KM7 — perubahan manual tetap tercatat di audit log.',
      });
      return fileResponse(pdf, PDF_MIME, `KM7_Jadwal_Shift_${month}.pdf`);
    }

    const buf = await buildShiftScheduleWorkbook(rows, {
      title: 'Jadwal Shift Karyawan — KM7 Minisoccer',
      month,
    });
    return fileResponse(buf, XLSX_MIME, `KM7_Jadwal_Shift_${month}.xlsx`);
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
