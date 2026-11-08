import { NextResponse } from 'next/server';
import { requireAdminAccess, getActor, clientIp } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { createPayroll } from '@/lib/repo/payroll.repo';
import { recordAudit } from '@/lib/repo/audit.repo';

const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

function periodRange(period: string) {
  const [year, month] = period.split('-').map(Number);
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 0));
  return { start, end };
}

async function attendanceStats(employeeId: string, period: string) {
  const { start, end } = periodRange(period);
  const [attendanceDays, scheduledDays] = await Promise.all([
    prisma.attendance.count({
      where: {
        employeeId,
        attendanceDate: { gte: start, lte: end },
        status: { in: ['PRESENT', 'LATE'] },
      },
    }),
    prisma.shift.count({
      where: { employeeId, shiftDate: { gte: start, lte: end } },
    }),
  ]);
  return { attendanceDays, scheduledDays };
}

/**
 * GET /api/v1/hris/payrolls/preview?employeeId=&period=
 * Menghitung usulan gaji dari absensi + upah harian karyawan.
 */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const period = searchParams.get('period') || '';
  const employeeId = searchParams.get('employeeId') || '';
  if (!PERIOD_RE.test(period) || !employeeId) {
    return NextResponse.json({ success: false, message: 'employeeId dan period (YYYY-MM) wajib diisi.' }, { status: 400 });
  }

  try {
    const employee = await prisma.employee.findUnique({
      where: { id: employeeId },
      include: { user: { select: { fullName: true } } },
    });
    if (!employee) {
      return NextResponse.json({ success: false, message: 'Karyawan tidak ditemukan.' }, { status: 404 });
    }
    const stats = await attendanceStats(employeeId, period);
    const suggestedBaseSalary = employee.dailyRate > 0 ? employee.dailyRate * stats.attendanceDays : 0;
    return NextResponse.json({
      success: true,
      employee: { id: employee.id, name: employee.user.fullName, position: employee.position },
      period,
      dailyRate: employee.dailyRate,
      ...stats,
      suggestedBaseSalary,
      suggestedWorkDays: stats.attendanceDays,
      note:
        employee.dailyRate > 0
          ? `Upah harian Rp ${employee.dailyRate.toLocaleString('id-ID')} × ${stats.attendanceDays} hari hadir.`
          : 'Upah harian belum diisi pada profil karyawan; isi manual atau atur upah harian di HRIS.',
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

/**
 * POST /api/v1/hris/payrolls/preview { period }
 * Buat payroll otomatis untuk semua karyawan aktif yang memiliki upah harian
 * dan belum punya payroll pada periode tersebut.
 */
export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const body = await req.json().catch(() => ({}));
    const period = String(body?.period ?? '');
    if (!PERIOD_RE.test(period)) {
      return NextResponse.json({ success: false, message: 'Format periode harus YYYY-MM.' }, { status: 400 });
    }
    const employees = await prisma.employee.findMany({
      where: { isActive: true, dailyRate: { gt: 0 } },
      include: { user: { select: { fullName: true } } },
    });
    const existed = await prisma.payroll.findMany({ where: { period }, select: { employeeId: true } });
    const existedIds = new Set(existed.map((row) => row.employeeId));

    const created: Array<{ employeeId: string; name: string; workDays: number; baseSalary: number }> = [];
    const skipped: Array<{ employeeId: string; name: string; reason: string }> = [];

    for (const employee of employees) {
      if (existedIds.has(employee.id)) {
        skipped.push({ employeeId: employee.id, name: employee.user.fullName, reason: 'Payroll periode ini sudah ada.' });
        continue;
      }
      const stats = await attendanceStats(employee.id, period);
      if (stats.attendanceDays === 0) {
        skipped.push({ employeeId: employee.id, name: employee.user.fullName, reason: 'Belum ada absensi hadir.' });
        continue;
      }
      const baseSalary = employee.dailyRate * stats.attendanceDays;
      await createPayroll({
        employeeId: employee.id,
        period,
        baseSalary,
        workDays: stats.attendanceDays,
        note: `Otomatis: ${stats.attendanceDays} hari hadir × Rp ${employee.dailyRate.toLocaleString('id-ID')}`,
      });
      created.push({ employeeId: employee.id, name: employee.user.fullName, workDays: stats.attendanceDays, baseSalary });
    }

    const actor = await getActor(req);
    await recordAudit({
      action: 'PAYROLL_AUTO_GENERATE',
      entity: 'payroll',
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { period, created: created.length, skipped: skipped.length },
    });

    return NextResponse.json({
      success: true,
      period,
      created,
      skipped,
      message: `${created.length} payroll dibuat otomatis, ${skipped.length} dilewati.`,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
