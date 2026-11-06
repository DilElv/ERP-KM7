import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { findAttendance, getEmployeeByUserId, listShifts } from '@/lib/repo/hris.repo';
import { todayISO } from '@/lib/date';

/**
 * GET /api/v1/hris/me
 * Profil karyawan yang sedang login + absensi hari ini.
 */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, message: 'Belum login.' }, { status: 401 });
  }

  const employee = await getEmployeeByUserId(session.user.id);
  if (!employee) {
    return NextResponse.json(
      { success: false, message: 'Akun ini tidak terhubung ke data karyawan.' },
      { status: 404 }
    );
  }

  const today = todayISO();
  const attendance = await findAttendance(employee.id, today);
  const shifts = await listShifts(employee.id, today, 7);

  return NextResponse.json({
    success: true,
    today,
    employee,
    attendance: attendance ?? null,
    shifts,
    user: { id: session.user.id, name: session.user.name, role: session.user.role },
  });
}
