import { analyticsService } from '@/modules/analytics/analytics.service';
import { buildTransactionsWorkbook } from '@/lib/export/excel';
import { buildTablePdf, formatIdr } from '@/lib/export/pdf';
import { fileResponse, PDF_MIME, XLSX_MIME } from '@/lib/export/response';
import { requireAdminAccess } from '@/lib/auth';
import { todayISO } from '@/lib/date';

/**
 * GET /api/v1/analytics/export?start=&end=&format=csv|xlsx|pdf
 * Unduh laporan keuangan (ledger uang masuk + pengeluaran). Admin only.
 */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const startDate = searchParams.get('start') || todayISO();
  const endDate = searchParams.get('end') || startDate;
  const format = (searchParams.get('format') || 'csv').toLowerCase();
  const period = `${startDate}_${endDate}`;

  try {
    const rows = await analyticsService.getTransactionsForExport(startDate, endDate);

    if (format === 'xlsx') {
      const buf = await buildTransactionsWorkbook(rows, {
        title: 'Laporan Keuangan KM7 Minisoccer Arena',
        period: `${startDate} s/d ${endDate}`,
      });
      return fileResponse(buf, XLSX_MIME, `KM7_Laporan_Keuangan_${period}.xlsx`);
    }

    if (format === 'pdf') {
      const total = rows.reduce((acc, r) => acc + r.Nominal, 0);
      const pdf = await buildTablePdf({
        title: 'Laporan Keuangan KM7 Minisoccer Arena',
        subtitle: `Periode ${startDate} s/d ${endDate} · ${rows.length} transaksi`,
        columns: [
          { header: 'Tanggal', width: 70 },
          { header: 'Kategori', width: 105 },
          { header: 'Deskripsi', width: 235 },
          { header: 'Sumber', width: 75 },
          { header: 'Metode', width: 105 },
          { header: 'Nominal', width: 100, align: 'right' },
          { header: 'Status', width: 55 },
        ],
        rows: rows.map((r) => [
          r.Tanggal,
          r.Kategori,
          r.Deskripsi,
          r.Sumber,
          r.Metode,
          formatIdr(r.Nominal),
          r.Status,
        ]),
        totalLabel: 'TOTAL BERSIH (MASUK − KELUAR)',
        totalValue: formatIdr(total),
        footerNote: `Dibuat otomatis oleh KM7 Minisoccer ERP pada ${new Date().toISOString()}`,
      });
      return fileResponse(pdf, PDF_MIME, `KM7_Laporan_Keuangan_${period}.pdf`);
    }

    const csv = analyticsService.generateCSV(rows);
    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="KM7_Laporan_Keuangan_${period}.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ success: false, message: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
