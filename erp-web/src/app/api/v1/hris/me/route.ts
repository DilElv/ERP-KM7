import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import {
  findAttendance,
  findShiftChangeEvidence,
  getEmployeeByUserId,
  listAttendanceHistory,
  listShifts,
} from '@/lib/repo/hris.repo';
import { buildShiftLabels } from '@/modules/hr/shift-evidence';
import { todayISO } from '@/lib/date';

/**
 * GET /api/v1/hris/me
 * Profil karyawan yang sedang login + absensi hari ini, riwayat pribadi,
 * jadwal 14 hari, notifikasi perubahan shift, dan aktivitas akun sendiri.
 * Tidak pernah mengembalikan data karyawan lain atau nominal keuangan.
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
  const [attendance, shifts, history, activity, shiftChange] = await Promise.all([
    findAttendance(employee.id, today),
    listShifts(employee.id, today, 14),
    listAttendanceHistory(employee.id, 30),
    prisma.auditLog.findMany({
      where: { actorId: session.user.id },
      orderBy: { createdAt: 'desc' },
      take: 15,
      select: { id: true, action: true, entity: true, createdAt: true },
    }),
    findShiftChangeEvidence(employee.id, today),
  ]);

  // Shift yang dibuat/diubah dalam 7 hari terakhir ditampilkan sebagai
  // notifikasi. Data berasal dari kolom updatedAt yang bersifat additive.
  const since = Date.now() - 7 * 86_400_000;
  const notifications = shifts
    .filter((shift) => shift.date >= today && shift.updatedAt && new Date(shift.updatedAt).getTime() >= since)
    .map((shift) => ({
      date: shift.date,
      startTime: shift.startTime,
      endTime: shift.endTime,
      notes: shift.notes ?? '',
      updatedAt: shift.updatedAt!,
    }))
    .slice(0, 5);

  return NextResponse.json({
    success: true,
    today,
    employee,
    attendance: attendance ?? null,
    shifts,
    history,
    notifications,
    shiftChange: shiftChange ?? null,
    shiftLabels: buildShiftLabels({
      initialShift: shifts.find((shift) => shift.date === today) ?? null,
      proposedStartTime: shiftChange?.newStartTime,
      proposedEndTime: shiftChange?.newEndTime,
      proposedOff: shiftChange?.isOff,
    }),
    activity: activity.map((row) => ({
      id: row.id,
      action: row.action,
      entity: row.entity,
      createdAt: row.createdAt.toISOString(),
    })),
    user: { id: session.user.id, name: session.user.name, role: session.user.role },
  });
}
