import { NextResponse } from 'next/server';
import { isCronRequest } from '@/lib/cron-auth';
import { syncPendingSheets } from '@/modules/automation/sheets-sync.service';
import { countPendingSheetSync } from '@/lib/repo/finance.repo';

export const dynamic = 'force-dynamic';

/**
 * POST/GET /api/v1/cron/sheets
 * Retry otomatis sinkronisasi ledger ke Google Sheets (dipanggil systemd timer).
 */
async function run(req: Request) {
  if (!isCronRequest(req)) {
    return NextResponse.json({ success: false, message: 'Cron secret tidak valid.' }, { status: 401 });
  }
  try {
    const result = await syncPendingSheets(200);
    return NextResponse.json({
      ...result,
      pendingAfter: await countPendingSheetSync(),
      ranAt: new Date().toISOString(),
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

export async function GET(req: Request) {
  return run(req);
}

export async function POST(req: Request) {
  return run(req);
}
