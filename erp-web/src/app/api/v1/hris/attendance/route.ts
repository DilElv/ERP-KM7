import { NextResponse } from 'next/server';
import { listAttendance } from '@/lib/repo/hris.repo';
import { requireAdminAccess } from '@/lib/auth';
import { todayISO } from '@/lib/date';

/**
 * GET /api/v1/hris/attendance?date=YYYY-MM-DD
 * Log kehadiran semua karyawan pada satu tanggal (admin only — memuat foto
 * dan data pribadi, PRD v2 §2).
 */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const date = searchParams.get('date') || todayISO();
  try {
    const attendance = await listAttendance(date);
    return NextResponse.json({ success: true, date, attendance });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
