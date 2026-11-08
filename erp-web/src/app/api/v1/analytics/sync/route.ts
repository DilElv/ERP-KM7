import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { countPendingSheetSync } from '@/lib/repo/finance.repo';
import { recordAudit } from '@/lib/repo/audit.repo';
import { isSheetsSyncEnabled } from '@/lib/system-settings';
import { syncPendingSheets } from '@/modules/automation/sheets-sync.service';

/**
 * POST /api/v1/analytics/sync
 * Dorong baris ledger + pengeluaran yang belum tersinkron ke Google Sheets
 * lewat webhook n8n (`N8N_WEBHOOK_SHEETS`).
 *
 * GET mengembalikan jumlah baris yang menunggu sinkronisasi.
 */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const pending = await countPendingSheetSync();
    return NextResponse.json({
      success: true,
      configured: Boolean(process.env.N8N_WEBHOOK_SHEETS?.trim()),
      enabled: await isSheetsSyncEnabled(),
      pending,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const result = await syncPendingSheets(200);
    const actor = await getActor(req);
    await recordAudit({
      action: 'SHEETS_SYNC',
      entity: 'ledger',
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: {
        rowCount: result.sent,
        ledgers: result.ledgers ?? [],
        ok: result.success,
        httpStatus: result.httpStatus ?? null,
        message: result.message,
        mode: result.mode,
      },
    });
    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
