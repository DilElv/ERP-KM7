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

const WEBHOOK_ENV: Record<CashLedgerCode, string> = {
  KAS_PARKIR: 'N8N_WEBHOOK_SHEETS_PARKIR',
  KAS_LAPANGAN: 'N8N_WEBHOOK_SHEETS_LAPANGAN',
};

/**
 * Webhook terpisah per buku kas. n8n menulis setiap panggilan ke satu tab sheet,
 * sehingga baris Kas Parkir dan Kas Lapangan tidak boleh dicampur dalam satu batch.
 */
function webhookFor(ledgerId: CashLedgerCode): string | null {
  const specific = process.env[WEBHOOK_ENV[ledgerId]]?.trim();
  if (specific) return specific;

  const base = process.env.N8N_WEBHOOK_SHEETS?.trim();
  if (!base) return null;
  const suffix = ledgerId === 'KAS_PARKIR' ? 'km7-sheets-parkir' : 'km7-sheets-lapangan';
  return /\/km7-sheets\/?$/.test(base)
    ? base.replace(/\/km7-sheets\/?$/, `/${suffix}`)
    : base;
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

  const rows = await getPendingSheetSync(limit);
  if (rows.length === 0) {
    return { success: true, mode: 'NOOP', sent: 0, pending: 0, message: 'Semua transaksi sudah tersinkron.' };
  }

  // Pisahkan per buku kas agar setiap webhook hanya menulis ke tabnya sendiri.
  const groups = new Map<CashLedgerCode, SheetSyncRow[]>();
  for (const row of rows) {
    const ledgerId = row.ledgerId as CashLedgerCode;
    const list = groups.get(ledgerId) ?? [];
    list.push(row);
    groups.set(ledgerId, list);
  }

  if (Array.from(groups.keys()).every((ledgerId) => !webhookFor(ledgerId))) {
    return {
      success: true,
      mode: 'MOCK',
      sent: 0,
      pending: rows.length,
      message: 'N8N_WEBHOOK_SHEETS belum diisi — data tetap aman di database.',
    };
  }

  let sent = 0;
  let lastHttpStatus: number | undefined;
  const failures: string[] = [];
  const ledgers: NonNullable<SheetsSyncResult['ledgers']> = [];

  for (const [ledgerId, group] of groups) {
    const url = webhookFor(ledgerId);
    const sheetTab = group[0].sheetTab;
    ledgers.push({
      ledger_id: ledgerId,
      cash_ledger: ledgerId,
      sheet_tab: sheetTab,
      row_count: group.length,
    });

    if (!url) {
      failures.push(`${ledgerId}: URL webhook belum diisi`);
      continue;
    }

    const started = Date.now();
    let httpStatus: number | undefined;
    let ok = false;
    let message = '';

    const sheetRows = group.map((row) => ({
      ...row,
      transaction_id: row.transactionId,
      ledger_id: row.ledgerId,
      cash_ledger: row.cashLedger,
      sheet_tab: row.sheetTab,
    }));

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: 'SHEETS_SYNC',
          rows: sheetRows,
          ledgers: ledgers.filter((entry) => entry.ledger_id === ledgerId),
          timestamp: new Date().toISOString(),
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      httpStatus = res.status;
      lastHttpStatus = httpStatus;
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
          message: `${ledgerId}: ${message}`,
          payload: { rowCount: group.length, sheetTab, ledgerId },
        },
      });
    } catch {
      /* log tidak boleh menggagalkan sinkronisasi */
    }

    if (ok) {
      await markSheetSynced(
        group.filter((row) => row.kind === 'REVENUE').map((row) => row.id),
        group.filter((row) => row.kind === 'EXPENSE').map((row) => row.id)
      );
      sent += group.length;
    } else {
      failures.push(`${ledgerId}: ${message}`);
    }
  }

  const success = sent === rows.length && failures.length === 0;
  return {
    success,
    mode: success ? 'SENT' : 'FAILED',
    sent,
    pending: rows.length - sent,
    message: success
      ? `Terkirim ke Google Sheets (${ledgers.length} tab, ${sent} baris).`
      : `Sinkronisasi belum lengkap: ${failures.join(' | ')}`,
    httpStatus: lastHttpStatus,
    ledgers,
  };
}
