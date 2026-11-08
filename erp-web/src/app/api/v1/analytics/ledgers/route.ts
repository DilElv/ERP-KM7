import { NextResponse } from 'next/server';
import { requireAdminAccess } from '@/lib/auth';
import { todayISO } from '@/lib/date';
import {
  CASH_LEDGERS,
  getCashLedgerSummary,
  getCashLedgerTrend,
  getLedgerOpeningBalance,
  listLedgerClosings,
} from '@/lib/repo/finance.repo';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * GET /api/v1/analytics/ledgers?start=YYYY-MM-DD&end=YYYY-MM-DD
 * Ringkasan saldo dua buku kas: Kas Parkir dan Kas Lapangan.
 */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const today = todayISO();
  const start = searchParams.get('start') || today;
  const end = searchParams.get('end') || start;

  if (!DATE_RE.test(start) || !DATE_RE.test(end) || start > end) {
    return NextResponse.json(
      { success: false, message: 'Rentang tanggal tidak valid.' },
      { status: 400 }
    );
  }

  try {
    const [ledgers, trend, openingParkir, openingLapangan, closings] = await Promise.all([
      getCashLedgerSummary(start, end),
      getCashLedgerTrend(start, end),
      getLedgerOpeningBalance('KAS_PARKIR', start),
      getLedgerOpeningBalance('KAS_LAPANGAN', start),
      listLedgerClosings(start, end),
    ]);
    return NextResponse.json({
      success: true,
      range: { start, end },
      ledgers: ledgers.map((row) => ({
        ...row,
        openingBalance: row.ledgerId === 'KAS_PARKIR' ? openingParkir : openingLapangan,
        endingBalance:
          (row.ledgerId === 'KAS_PARKIR' ? openingParkir : openingLapangan) + row.net,
      })),
      trend,
      closings,
      definitions: CASH_LEDGERS,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
