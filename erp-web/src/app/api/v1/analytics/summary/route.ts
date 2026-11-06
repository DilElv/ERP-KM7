import { NextResponse } from 'next/server';
import { analyticsService } from '@/modules/analytics/analytics.service';
import { requireAdminAccess } from '@/lib/auth';
import { todayISO } from '@/lib/date';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * GET /api/v1/analytics/summary?date=YYYY-MM-DD
 * GET /api/v1/analytics/summary?start=&end=&period=WEEKLY|MONTHLY
 * Rekap keuangan harian / mingguan / bulanan. Hanya untuk admin (PRD v2 §2).
 */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const start = searchParams.get('start');
  const end = searchParams.get('end');
  const periodParam = (searchParams.get('period') ?? 'DAILY').toUpperCase();
  const date = searchParams.get('date') || todayISO();

  try {
    if (start || end) {
      if (!start || !end || !DATE_RE.test(start) || !DATE_RE.test(end)) {
        return NextResponse.json(
          { success: false, message: 'Parameter start & end wajib berformat YYYY-MM-DD.' },
          { status: 400 }
        );
      }
      if (start > end) {
        return NextResponse.json(
          { success: false, message: 'Tanggal start tidak boleh setelah end.' },
          { status: 400 }
        );
      }

      const period = periodParam === 'MONTHLY' ? 'MONTHLY' : 'WEEKLY';
      const summary = await analyticsService.getRevenueSummaryRange(start, end, period);
      return NextResponse.json({ success: true, range: { start, end }, summary });
    }

    const summary = await analyticsService.getRevenueSummary(date);
    return NextResponse.json({ success: true, summary });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
