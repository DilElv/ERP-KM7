/**
 * Sinkronisasi ledger ke Google Sheets melalui webhook n8n.
 *
 * Dipakai oleh:
 *   - tombol "Sinkron Sheets" di dashboard,
 *   - verifikasi DP/pelunasan (otomatis, fire-and-forget),
 *   - cron `/api/v1/cron/sheets` untuk retry berkala.
 *
 * Baris hanya ditandai `syncedToSheets=true` setelah n8n membalas 2xx,
 * sehingga retry aman dan tidak menggandakan data.
 */

import { prisma } from '@/lib/prisma';
import { isSheetsSyncEnabled } from '@/lib/system-settings';
import {
  getPendingSheetSync,
  markSheetSynced,
  type CashLedgerCode,
  type SheetSyncRow,
} from '@/lib/repo/finance.repo';

const TIMEOUT_MS = 15_000;

export interface SheetsSyncResult {
  success: boolean;
  mode: 'SENT' | 'NOOP' | 'MOCK' | 'DISABLED' | 'FAILED';
  sent: number;
  pending: number;
  message: string;
  httpStatus?: number;
  ledgers?: Array<{ ledger_id: string; cash_ledger: string; sheet_tab: string; row_count: number }>;
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}

export async function syncPendingSheets(limit = 200): Promise<SheetsSyncResult> {
  if (!(await isSheetsSyncEnabled())) {
    return {
      success: true,
      mode: 'DISABLED',
      sent: 0,
      pending: 0,
      message: 'Sinkronisasi Google Sheets sedang NONAKTIF. Data tetap tersimpan di database.',
    };
  }

  const url = process.env.N8N_WEBHOOK_SHEETS?.trim();
  const rows = await getPendingSheetSync(limit);
  if (rows.length === 0) {
    return { success: true, mode: 'NOOP', sent: 0, pending: 0, message: 'Semua transaksi sudah tersinkron.' };
  }
  if (!url) {
    return {
      success: true,
      mode: 'MOCK',
      sent: 0,
      pending: rows.length,
      message: 'N8N_WEBHOOK_SHEETS belum diisi — data tetap aman di database.',
    };
  }

  const started = Date.now();
  let httpStatus: number | undefined;
  let ok = false;
  let message = '';

  const sheetRows = rows.map((row: SheetSyncRow) => ({
    ...row,
    transaction_id: row.transactionId,
    ledger_id: row.ledgerId,
    cash_ledger: row.cashLedger,
    sheet_tab: row.sheetTab,
  }));
  const ledgerIds = Array.from(new Set(rows.map((row) => row.ledgerId))) as CashLedgerCode[];
  const ledgers = ledgerIds.map((ledgerId) => ({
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
    message = ok ? `Terkirim ke Google Sheets (HTTP ${res.status}).` : `n8n menolak (HTTP ${res.status}).`;
  } catch (err: any) {
    message =
      err?.name === 'TimeoutError' || err?.name === 'AbortError'
        ? `Timeout setelah ${TIMEOUT_MS} ms.`
        : `Gagal menghubungi n8n: ${err.message}`;
  }

  try {
    await prisma.integrationLog.create({
      data: {
        provider: 'n8n',
        event: 'SHEETS_SYNC',
        targetHost: hostOf(url),
        ok,
        httpStatus: httpStatus ?? null,
        attempts: 1,
        durationMs: Date.now() - started,
        message,
        payload: { rowCount: rows.length, ledgers },
      },
    });
  } catch {
    /* log tidak boleh menggagalkan sinkronisasi */
  }

  if (ok) {
    await markSheetSynced(
      rows.filter((row) => row.kind === 'REVENUE').map((row) => row.id),
      rows.filter((row) => row.kind === 'EXPENSE').map((row) => row.id)
    );
  }

  return {
    success: ok,
    mode: ok ? 'SENT' : 'FAILED',
    sent: ok ? rows.length : 0,
    pending: ok ? 0 : rows.length,
    message,
    httpStatus,
    ledgers,
  };
}
