import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import {
  countPendingSheetSync,
  getPendingSheetSync,
  markSheetSynced,
} from '@/lib/repo/finance.repo';
import { recordAudit } from '@/lib/repo/audit.repo';
import { isSheetsSyncEnabled } from '@/lib/system-settings';

/**
 * POST /api/v1/analytics/sync
 *
 * Dorong baris ledger + pengeluaran yang belum tersinkron ke Google Sheets
 * lewat webhook n8n (`N8N_WEBHOOK_SHEETS`). Baris hanya ditandai
 * `syncedToSheets=true` setelah n8n membalas 2xx, sehingga retry aman.
 *
 * GET mengembalikan jumlah baris yang menunggu sinkronisasi.
 */

const TIMEOUT_MS = 15_000;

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
    if (!(await isSheetsSyncEnabled())) {
      return NextResponse.json({
        success: true,
        mode: 'DISABLED',
        sent: 0,
        message:
          'Sinkronisasi Google Sheets sedang dinonaktifkan Admin. Aktifkan sakelar di dashboard terlebih dahulu.',
      });
    }

    const url = process.env.N8N_WEBHOOK_SHEETS?.trim();
    const rows = await getPendingSheetSync(200);

    if (rows.length === 0) {
      return NextResponse.json({
        success: true,
        mode: 'NOOP',
        sent: 0,
        message: 'Semua transaksi sudah tersinkron.',
      });
    }

    if (!url) {
      return NextResponse.json({
        success: true,
        mode: 'MOCK',
        sent: 0,
        pending: rows.length,
        message:
          'N8N_WEBHOOK_SHEETS belum diisi — data tetap aman di database. Isi webhook n8n untuk mengaktifkan sinkronisasi.',
      });
    }

    const started = Date.now();
    let httpStatus: number | undefined;
    let ok = false;
    let message = '';

    // Payload menyertakan nama snake_case agar kontrak n8n/Sheets stabil,
    // sekaligus tetap kompatibel dengan field lama.
    const sheetRows = rows.map((row) => ({
      ...row,
      transaction_id: row.transactionId,
      ledger_id: row.ledgerId,
      cash_ledger: row.cashLedger,
      sheet_tab: row.sheetTab,
    }));
    const ledgers = Array.from(new Set(rows.map((row) => row.ledgerId))).map((ledgerId) => ({
      ledger_id: ledgerId,
      cash_ledger: ledgerId,
      sheet_tab: rows.find((row) => row.ledgerId === ledgerId)?.sheetTab ?? ledgerId,
      row_count: rows.filter((row) => row.ledgerId === ledgerId).length,
    }));

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: 'SHEETS_SYNC',
          rows: sheetRows,
          ledgers,
          timestamp: new Date().toISOString(),
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      httpStatus = res.status;
      ok = res.ok;
      message = ok
        ? `Terkirim ke Google Sheets (HTTP ${res.status}).`
        : `n8n menolak (HTTP ${res.status}).`;
    } catch (err: any) {
      message =
        err?.name === 'TimeoutError' || err?.name === 'AbortError'
          ? `Timeout setelah ${TIMEOUT_MS} ms.`
          : `Gagal menghubungi n8n: ${err.message}`;
    }

    const durationMs = Date.now() - started;

    // Catat percobaan ke integration_logs (tidak boleh menggagalkan respons).
    try {
      await prisma.integrationLog.create({
        data: {
          provider: 'n8n',
          event: 'SHEETS_SYNC',
          targetHost: (() => {
            try {
              return new URL(url).host;
            } catch {
              return null;
            }
          })(),
          ok,
          httpStatus: httpStatus ?? null,
          attempts: 1,
          durationMs,
          message,
          payload: { rowCount: rows.length, ledgers },
        },
      });
    } catch {
      /* abaikan kegagalan log */
    }

    if (ok) {
      await markSheetSynced(
        rows.filter((r) => r.kind === 'REVENUE').map((r) => r.id),
        rows.filter((r) => r.kind === 'EXPENSE').map((r) => r.id)
      );
    }

    const actor = await getActor(req);
    await recordAudit({
      action: 'SHEETS_SYNC',
      entity: 'ledger',
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { rowCount: rows.length, ledgers, ok, httpStatus, message },
    });

    return NextResponse.json({
      success: ok,
      mode: 'SENT',
      sent: ok ? rows.length : 0,
      pending: ok ? 0 : rows.length,
      ledgers,
      message,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
