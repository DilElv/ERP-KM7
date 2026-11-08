import { NextResponse } from 'next/server';
import { requireAdminAccess } from '@/lib/auth';
import { createExternalRevenue, markExternalRevenueSynced } from '@/lib/repo/finance.repo';
import { n8nAutomationService } from '@/modules/automation/n8n.service';

/**
 * POST /api/v1/analytics/external-revenue
 * Input manual pendapatan eksternal (parkir, dll) lalu sinkron ke n8n.
 * Body: { type, amount, description, source?, reportedByPhone? }
 */
export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { type, amount, description, source, reportedByPhone, date } = await req.json();

  if (!type || !amount || !description) {
    return NextResponse.json(
      { success: false, message: 'type, amount, dan description wajib diisi.' },
      { status: 400 }
    );
  }

  const record = await createExternalRevenue({
    kategori: String(type).toUpperCase(),
    deskripsi: description,
    nominal: Number(amount),
    tanggal: typeof date === 'string' && date ? date : undefined,
    sumber: source || 'ADMIN_MANUAL',
    metode: 'TUNAI',
    status: 'VERIFIED',
    reportedByPhone: reportedByPhone || 'ADMIN',
    syncedToSheets: false,
  });

  // Trigger webhook n8n → Google Sheets
  const sync = await n8nAutomationService.notifyExternalRevenue({
    transactionId: record.id,
    type: record.kategori as 'PARKING' | 'OTHERS',
    amount: record.nominal,
    description: record.deskripsi,
    reportedByPhone: reportedByPhone || 'ADMIN',
    reportedAt: new Date().toISOString(),
    ledgerId: record.kategori === 'PARKING' ? 'KAS_PARKIR' : 'KAS_LAPANGAN',
    cashLedger: record.kategori === 'PARKING' ? 'KAS_PARKIR' : 'KAS_LAPANGAN',
    sheetTab: record.kategori === 'PARKING' ? 'Kas Parkir' : 'Kas Lapangan',
  });

  // Hanya tandai tersinkron bila n8n benar-benar menerima (bukan mode mock).
  const syncedNow = sync.success && sync.mode === 'SENT';
  if (syncedNow) await markExternalRevenueSynced(record.id);

  return NextResponse.json(
    {
      success: true,
      data: record,
      message: syncedNow
        ? 'Pendapatan eksternal berhasil dicatat dan dikirim ke Google Sheets.'
        : 'Pendapatan eksternal berhasil dicatat. Sinkronisasi Google Sheets menunggu (n8n belum dikonfigurasi atau gagal).',
    },
    { status: 201 }
  );
}
