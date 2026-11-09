import { NextResponse } from 'next/server';
import { requireAdminAccess } from '@/lib/auth';
import { listPayrolls } from '@/lib/repo/payroll.repo';
import { fileResponse } from '@/lib/export/response';
import { todayISO } from '@/lib/date';

const csv = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;

/** GET /api/v1/hris/payrolls/export?period=YYYY-MM */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  const period = new URL(req.url).searchParams.get('period') || todayISO().slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
    return NextResponse.json({ success: false, message: 'Periode harus YYYY-MM.' }, { status: 400 });
  }
  try {
    const rows = await listPayrolls(period);
    const header = ['Karyawan', 'Posisi', 'Periode', 'Gaji Pokok', 'Potongan Lain', 'Gaji Bersih', 'Status'];
    const lines = rows.map((row) => [row.employeeName, row.position, row.period, row.baseSalary, row.deduction, row.netAmount, row.status].map(csv).join(','));
    return fileResponse(Buffer.from(`\uFEFF${[header.map(csv).join(','), ...lines].join('\r\n')}`, 'utf8'), 'text/csv; charset=utf-8', `penggajian-km7-${period}.csv`);
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
