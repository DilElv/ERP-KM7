import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/repo/audit.repo';

const CONFIRMATION = 'HAPUS SEMUA DATA KEUANGAN';

/**
 * Reset catatan keuangan operasional/manual setelah konfirmasi ketik ulang.
 * Booking, pembayaran booking, user, dan karyawan sengaja TIDAK disentuh.
 */
export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const body = await req.json();
    if (String(body?.confirmation ?? '').trim() !== CONFIRMATION) {
      return NextResponse.json(
        { success: false, message: `Ketik persis "${CONFIRMATION}" untuk melanjutkan.` },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      // Transaksi yang terhubung ke booking adalah jejak pembayaran booking dan
      // dipertahankan agar status booking tidak rusak.
      const transactions = await tx.transaction.deleteMany({ where: { bookingId: null } });
      const externalRevenue = await tx.externalRevenue.deleteMany({});
      const expenses = await tx.expense.deleteMany({});
      await tx.payroll.updateMany({ data: { expenseId: null } });
      const transfers = await tx.cashLedgerTransfer.deleteMany({});
      const closings = await tx.cashLedgerClosing.deleteMany({});
      return { transactions: transactions.count, externalRevenue: externalRevenue.count, expenses: expenses.count, transfers: transfers.count, closings: closings.count };
    });

    const actor = await getActor(req);
    await recordAudit({
      action: 'FINANCE_RESET_MANUAL_DATA',
      entity: 'finance',
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: result,
    });
    return NextResponse.json({ success: true, result, message: 'Data keuangan operasional/manual berhasil direset. Data booking tidak dihapus.' });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
