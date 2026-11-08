/**
 * Util CSV murni (tanpa dependensi server).
 *
 * Sengaja dipisah dari `modules/analytics/analytics.service.ts` agar aman
 * diimpor dari client component (dashboard admin) — service analitik kini
 * mengakses database dan tidak boleh ikut ter-bundle ke browser.
 */

import type { TransactionExportRow } from './types';

/** Parser CSV sederhana (mendukung tanda kutip ganda dan newline CRLF). */
export function parseCsvText(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const source = text.replace(/^\uFEFF/, '');

  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (char === '\n') {
      row.push(cell.trim());
      if (row.some((value) => value !== '')) rows.push(row);
      row = [];
      cell = '';
    } else if (char !== '\r') {
      cell += char;
    }
  }
  row.push(cell.trim());
  if (row.some((value) => value !== '')) rows.push(row);
  return rows;
}

/** Ubah CSV menjadi objek berdasarkan baris header (nama kolom dinormalisasi). */
export function csvToObjects(text: string): Array<Record<string, string>> {
  const rows = parseCsvText(text);
  if (rows.length < 2) return [];
  const headers = rows[0].map((header) =>
    header
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
  );
  return rows.slice(1).map((row) => {
    const item: Record<string, string> = {};
    headers.forEach((header, index) => {
      item[header] = row[index] ?? '';
    });
    return item;
  });
}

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
