import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { attendanceService } from '@/modules/hr/attendance.service';
import { getEmployeeByUserId } from '@/lib/repo/hris.repo';
import { hasValidAdminApiKey } from '@/lib/auth';

/**
 * POST /api/v1/hris/clock-in
 * Absensi masuk (selfie + timestamp server).
 * Body: { photoUrl, deviceTimestamp, latitude?, longitude?, employeeId? }
 *
 * Identitas karyawan SELALU diambil dari sesi login. `employeeId` di body hanya
 * diterima bersama API key admin yang valid (jalur mesin), bukan jalur publik —
 * supaya orang tidak bisa absen atas nama karyawan lain.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { photoUrl, deviceTimestamp, latitude, longitude, shiftChangeId } = body;

    let employeeId: string | undefined;

    // Utamakan identitas dari sesi login (lebih aman).
    const session = await auth();
    if (session?.user?.id) {
      const self = await getEmployeeByUserId(session.user.id);
      if (self) employeeId = self.id;
    }

    // Jalur mesin/admin: wajib API key yang benar (mode dev tidak membuka).
    if (!employeeId && hasValidAdminApiKey(req)) {
      employeeId = typeof body.employeeId === 'string' ? body.employeeId : undefined;
    }

    if (!employeeId) {
      return NextResponse.json(
        { success: false, message: 'Login sebagai karyawan untuk melakukan absensi.' },
        { status: 401 }
      );
    }

    if (!photoUrl || !deviceTimestamp) {
      return NextResponse.json(
        { success: false, message: 'photoUrl dan deviceTimestamp wajib diisi.' },
        { status: 400 }
      );
    }

    const result = await attendanceService.clockIn({
      employeeId,
      photoUrl,
      deviceTimestamp,
      latitude,
      longitude,
      shiftChangeId: typeof shiftChangeId === 'string' && shiftChangeId.trim() ? shiftChangeId.trim() : undefined,
    });

    return NextResponse.json(result, { status: result.success ? 200 : 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
