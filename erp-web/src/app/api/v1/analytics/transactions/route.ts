import { NextResponse } from 'next/server';
import { analyticsService } from '@/modules/analytics/analytics.service';
import { requireAdminAccess } from '@/lib/auth';
import { todayISO } from '@/lib/date';

/**
 * GET /api/v1/analytics/transactions?date=YYYY-MM-DD
 * Daftar transaksi (uang masuk + pengeluaran) satu hari untuk admin.
 */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const date = searchParams.get('date') || todayISO();

  try {
    const rows = await analyticsService.getTransactionsForExport(date, date);
    return NextResponse.json({ success: true, date, rows });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
