/**
 * Pembuat berkas Excel (.xlsx) untuk laporan KM7.
 * Dipakai di sisi server (route handler) — jangan diimpor dari client.
 */

import ExcelJS from 'exceljs';
import type { TransactionExportRow } from '@/lib/types';
import type { AttendanceView } from '@/lib/repo/hris.repo';

const IDR = '#,##0';

/** Laporan keuangan (transaksi) → workbook .xlsx */
export async function buildTransactionsWorkbook(
  rows: TransactionExportRow[],
  meta: { title: string; period: string }
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'KM7 Minisoccer ERP';
  wb.created = new Date();

  const ws = wb.addWorksheet('Transaksi', {
    views: [{ state: 'frozen', ySplit: 3 }],
  });

  ws.mergeCells('A1:G1');
  ws.getCell('A1').value = meta.title;
  ws.getCell('A1').font = { bold: true, size: 13 };
  ws.mergeCells('A2:G2');
  ws.getCell('A2').value = `Periode: ${meta.period}`;
  ws.getCell('A2').font = { size: 10, color: { argb: 'FF666666' } };

  ws.columns = [
    { header: 'Tanggal', key: 'tanggal', width: 14 },
    { header: 'Kategori', key: 'kategori', width: 20 },
    { header: 'Deskripsi', key: 'deskripsi', width: 46 },
    { header: 'Sumber', key: 'sumber', width: 16 },
    { header: 'Metode', key: 'metode', width: 20 },
    { header: 'Nominal (IDR)', key: 'nominal', width: 18 },
    { header: 'Status', key: 'status', width: 12 },
  ];

  const headerRow = ws.getRow(3);
  headerRow.font = { bold: true };
  headerRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8F0E8' } };
    cell.border = { bottom: { style: 'thin', color: { argb: 'FFBBBBBB' } } };
  });

  for (const r of rows) {
    ws.addRow({
      tanggal: r.Tanggal,
      kategori: r.Kategori,
      deskripsi: r.Deskripsi,
      sumber: r.Sumber,
      metode: r.Metode,
      nominal: r.Nominal,
      status: r.Status,
    });
  }

  const total = rows.reduce((acc, r) => acc + r.Nominal, 0);
  const totalRow = ws.addRow({ deskripsi: 'TOTAL', nominal: total });
  totalRow.font = { bold: true };
  totalRow.getCell('nominal').numFmt = IDR;

  ws.getColumn('nominal').numFmt = IDR;
  ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: 7 } };

  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out);
}

export interface ShiftScheduleExportRow {
  date: string;
  role: string;
  nama: string;
  shift: string;
  time: string;
}

/** Jadwal shift bulanan → workbook .xlsx */
export async function buildShiftScheduleWorkbook(
  rows: ShiftScheduleExportRow[],
  meta: { title: string; month: string }
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'KM7 Minisoccer ERP';
  wb.created = new Date();

  const ws = wb.addWorksheet('Jadwal Shift', { views: [{ state: 'frozen', ySplit: 3 }] });
  ws.mergeCells('A1:E1');
  ws.getCell('A1').value = meta.title;
  ws.getCell('A1').font = { bold: true, size: 13 };
  ws.mergeCells('A2:E2');
  ws.getCell('A2').value = `Bulan: ${meta.month}`;
  ws.getCell('A2').font = { size: 10, color: { argb: 'FF666666' } };

  ws.columns = [
    { header: 'Tanggal', key: 'date', width: 14 },
    { header: 'Label', key: 'role', width: 20 },
    { header: 'Nama', key: 'nama', width: 26 },
    { header: 'Shift', key: 'shift', width: 16 },
    { header: 'Jam', key: 'time', width: 16 },
  ];

  const headerRow = ws.getRow(3);
  headerRow.font = { bold: true };
  headerRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8F0E8' } };
  });

  for (const row of rows) {
    ws.addRow(row);
  }

  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out);
}

/** Laporan absensi karyawan → workbook .xlsx */
export async function buildAttendanceWorkbook(
  rows: AttendanceView[],
  meta: { title: string; date: string }
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'KM7 Minisoccer ERP';
  wb.created = new Date();

  const ws = wb.addWorksheet('Absensi', { views: [{ state: 'frozen', ySplit: 3 }] });

  ws.mergeCells('A1:F1');
  ws.getCell('A1').value = meta.title;
  ws.getCell('A1').font = { bold: true, size: 13 };
  ws.mergeCells('A2:F2');
  ws.getCell('A2').value = `Tanggal: ${meta.date}`;
  ws.getCell('A2').font = { size: 10, color: { argb: 'FF666666' } };

  ws.columns = [
    { header: 'Nama', key: 'nama', width: 24 },
    { header: 'Clock-In (WIB)', key: 'masuk', width: 18 },
    { header: 'Clock-Out (WIB)', key: 'keluar', width: 18 },
    { header: 'Status', key: 'status', width: 16 },
    { header: 'Foto', key: 'foto', width: 44 },
    { header: 'Tanggal', key: 'tanggal', width: 14 },
  ];

  const headerRow = ws.getRow(3);
  headerRow.font = { bold: true };
  headerRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8F0E8' } };
  });

  const wib = (iso: string) =>
    new Date(iso).toLocaleTimeString('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
    });

  for (const a of rows) {
    ws.addRow({
      nama: a.employeeName ?? a.employeeId,
      masuk: wib(a.clockInAt),
      keluar: a.clockOutAt ? wib(a.clockOutAt) : '-',
      status: a.status === 'LATE' ? 'Terlambat' : a.status === 'PRESENT' ? 'Tepat Waktu' : 'Absen',
      foto: a.photoUrl,
      tanggal: a.attendanceDate,
    });
  }

  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out);
}
