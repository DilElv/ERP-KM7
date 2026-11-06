import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { attendanceService } from '@/modules/hr/attendance.service';
import { getEmployeeByUserId } from '@/lib/repo/hris.repo';
import { hasValidAdminApiKey } from '@/lib/auth';

/**
 * POST /api/v1/hris/clock-out
 * Presensi keluar (clock-out). Identitas diambil dari sesi login; `employeeId`
 * di body hanya berlaku bersama API key admin (jalur mesin).
 */
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    let employeeId: string | undefined;

    const session = await auth();
    if (session?.user?.id) {
      const self = await getEmployeeByUserId(session.user.id);
      if (self) employeeId = self.id;
    }

    if (!employeeId && hasValidAdminApiKey(req)) {
      employeeId = typeof body.employeeId === 'string' ? body.employeeId : undefined;
    }

    if (!employeeId) {
      return NextResponse.json(
        { success: false, message: 'Login sebagai karyawan untuk melakukan absensi.' },
        { status: 401 }
      );
    }

    const result = await attendanceService.clockOut(employeeId);
    return NextResponse.json(result, { status: result.success ? 200 : 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
