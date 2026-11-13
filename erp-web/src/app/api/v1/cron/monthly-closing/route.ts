import { NextResponse } from 'next/server';
import { isCronRequest } from '@/lib/cron-auth';
import { todayISO } from '@/lib/date';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/repo/audit.repo';
import { closeLedgerDay, type CashLedgerCode } from '@/lib/repo/finance.repo';

export const dynamic = 'force-dynamic';

const LEDGERS: CashLedgerCode[] = ['KAS_LAPANGAN', 'KAS_PARKIR'];

/**
 * Penutupan terjadwal setiap tanggal 28 pukul 23.59 WIB.
 * Endpoint idempoten agar aman bila systemd mencoba ulang setelah gangguan.
 */
async function run(req: Request) {
  if (!isCronRequest(req)) {
    return NextResponse.json({ success: false, message: 'Cron secret tidak valid.' }, { status: 401 });
  }

  const date = todayISO();
  if (date.slice(-2) !== '28') {
    return NextResponse.json({ success: true, skipped: true, message: 'Penutupan bulanan hanya berjalan tanggal 28 WIB.' });
  }

  try {
    const results = await Promise.all(
      LEDGERS.map(async (ledgerId) => {
        const existing = await prisma.cashLedgerClosing.findUnique({
          where: { ledgerId_closingDate: { ledgerId, closingDate: new Date(`${date}T00:00:00.000Z`) } },
          select: { id: true, closingBalance: true },
        });
        if (existing) return { ledgerId, status: 'already_closed' as const, id: existing.id, closingBalance: existing.closingBalance };

        const row = await closeLedgerDay({
          ledgerId,
          date,
          actorName: 'SYSTEM · tutup buku otomatis tanggal 28',
          note: 'Penutupan otomatis tanggal 28 pukul 23.59 WIB.',
        });
        return { ledgerId, status: 'closed' as const, id: row.id, closingBalance: row.closingBalance };
      })
    );

    await recordAudit({
      action: 'MONTHLY_LEDGER_CLOSE',
      entity: 'cash_ledger_closing',
      entityId: date,
      actorName: 'SYSTEM',
      actorRole: 'SYSTEM',
      metadata: { date, results, cutoff: '23:59 Asia/Jakarta' },
    });

    return NextResponse.json({ success: true, date, results, message: 'Kas Lapangan dan Kas Parkir telah diproses terpisah.' });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

export async function GET(req: Request) {
  return run(req);
}

export async function POST(req: Request) {
  return run(req);
}
