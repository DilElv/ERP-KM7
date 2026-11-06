/**
 * Util CSV murni (tanpa dependensi server).
 *
 * Sengaja dipisah dari `modules/analytics/analytics.service.ts` agar aman
 * diimpor dari client component (dashboard admin) — service analitik kini
 * mengakses database dan tidak boleh ikut ter-bundle ke browser.
 */

import type { TransactionExportRow } from './types';

/** Susun isi CSV dari baris transaksi rekap keuangan. */
export function generateTransactionCSV(rows: TransactionExportRow[]): string {
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]).join(',');
  const lines = rows.map((r) =>
    [
      r.Tanggal,
      `"${r.Kategori}"`,
      `"${r.Deskripsi}"`,
      r.Sumber,
      `"${r.Metode}"`,
      r.Nominal,
      r.Status,
    ].join(',')
  );
  return [headers, ...lines].join('\n');
}
