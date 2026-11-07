import { NextResponse } from 'next/server';
import { requireAdminAccess } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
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
 * GET /api/v1/hris/shifts/month?month=YYYY-MM
 * Jadwal seluruh karyawan dalam satu bulan (admin only).
 */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const month = searchParams.get('month') ?? new Date().toISOString().slice(0, 7);
  if (!MONTH_RE.test(month)) {
    return NextResponse.json(
      { success: false, message: 'Format bulan harus YYYY-MM.' },
      { status: 400 }
    );
  }

  const totalDays = daysInMonth(month);
  const from = toDbDate(dateInMonth(month, 1));
  const to = toDbDate(dateInMonth(month, totalDays));

  try {
    const [employees, shifts] = await Promise.all([
      prisma.employee.findMany({
        include: { user: { select: { fullName: true, phone: true } } },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.shift.findMany({
        where: { shiftDate: { gte: from, lte: to } },
        orderBy: { shiftDate: 'asc' },
      }),
    ]);

    const byEmployee = new Map<string, typeof shifts>();
    for (const shift of shifts) {
      const list = byEmployee.get(shift.employeeId) ?? [];
      list.push(shift);
      byEmployee.set(shift.employeeId, list);
    }

    const rows = employees
      .map((employee) => {
        const role = scheduleRoleForPosition(employee.position);
        return {
          id: employee.id,
          nama: employee.user.fullName,
          phone: employee.user.phone,
          posisi: employee.position,
          status: employee.isActive ? ('ACTIVE' as const) : ('INACTIVE' as const),
          label: role ? roleLabel(role) : ('Lainnya' as const),
          shifts: (byEmployee.get(employee.id) ?? []).map((shift) => ({
            date: fromDbDate(shift.shiftDate),
            startTime: shift.startTime,
            endTime: shift.endTime,
            notes: shift.notes,
          })),
        };
      })
      .filter((employee) => employee.label !== 'Lainnya');

    return NextResponse.json({ success: true, month, days: totalDays, employees: rows });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
