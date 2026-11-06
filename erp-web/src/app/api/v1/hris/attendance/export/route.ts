import { listAttendance } from '@/lib/repo/hris.repo';
import { buildAttendanceWorkbook } from '@/lib/export/excel';
import { buildTablePdf } from '@/lib/export/pdf';
import { fileResponse, PDF_MIME, XLSX_MIME } from '@/lib/export/response';
import { requireAdminAccess } from '@/lib/auth';
import { todayISO } from '@/lib/date';

/**
 * GET /api/v1/hris/attendance/export?date=&format=xlsx|pdf
 * Unduh rekap kehadiran karyawan pada satu tanggal (admin only).
 */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const date = searchParams.get('date') || todayISO();
  const format = (searchParams.get('format') || 'xlsx').toLowerCase();

  const wib = (iso: string) =>
    new Date(iso).toLocaleTimeString('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
    });

  const statusLabel = (s: string) =>
    s === 'LATE' ? 'Terlambat' : s === 'PRESENT' ? 'Tepat Waktu' : 'Absen';

  try {
    const rows = await listAttendance(date);

    if (format === 'pdf') {
      const pdf = await buildTablePdf({
        title: 'Rekap Kehadiran Karyawan — KM7 Minisoccer Arena',
        subtitle: `Tanggal ${date} · ${rows.length} catatan presensi`,
        columns: [
          { header: 'Nama', width: 165 },
          { header: 'Clock-In (WIB)', width: 95 },
          { header: 'Clock-Out (WIB)', width: 100 },
          { header: 'Status', width: 90 },
          { header: 'Foto Selfie', width: 240 },
          { header: 'Tanggal', width: 70 },
        ],
        rows: rows.map((a) => [
          a.employeeName ?? a.employeeId,
          wib(a.clockInAt),
          a.clockOutAt ? wib(a.clockOutAt) : '-',
          statusLabel(a.status),
          a.photoUrl,
          a.attendanceDate,
        ]),
        totalLabel: 'TOTAL HADIR',
        totalValue: `${rows.length} karyawan`,
        footerNote: 'Clock-in/clock-out diverifikasi timestamp server (anti-backdating).',
      });
      return fileResponse(pdf, PDF_MIME, `KM7_Absensi_${date}.pdf`);
    }

    const buf = await buildAttendanceWorkbook(rows, {
      title: 'Rekap Kehadiran Karyawan — KM7 Minisoccer Arena',
      date,
    });
    return fileResponse(buf, XLSX_MIME, `KM7_Absensi_${date}.xlsx`);
  } catch (err: any) {
    return new Response(JSON.stringify({ success: false, message: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
