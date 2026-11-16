import { NextResponse } from 'next/server';
import { isCronRequest } from '@/lib/cron-auth';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/repo/audit.repo';
import { closeLedgerDay, type CashLedgerCode } from '@/lib/repo/finance.repo';
import { getCashCloseSettings } from '@/lib/system-settings';
import { syncCashLedgerSummary } from '@/modules/automation/sheets-sync.service';

export const dynamic = 'force-dynamic';

const LEDGERS: CashLedgerCode[] = ['KAS_LAPANGAN', 'KAS_PARKIR'];

/**
 * Penutupan terjadwal mengikuti pengaturan admin; cron memeriksa setiap hari.
 * Endpoint idempoten agar aman bila systemd mencoba ulang setelah gangguan.
 */
async function run(req: Request) {
  if (!isCronRequest(req)) {
    return NextResponse.json({ success: false, message: 'Cron secret tidak valid.' }, { status: 401 });
  }

  const settings = await getCashCloseSettings();
  const now = new Date();
  const local = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const part = (type: string) => Number(local.find((item) => item.type === type)?.value ?? 0);
  const date = `${part('year')}-${String(part('month')).padStart(2, '0')}-${String(part('day')).padStart(2, '0')}`;
  const currentMinute = part('hour') * 60 + part('minute');
  const targetMinute = settings.hour * 60 + settings.minute;
  if (part('day') !== settings.day || currentMinute < targetMinute) {
    return NextResponse.json({ success: true, skipped: true, message: `Tutup buku dijadwalkan tanggal ${settings.day} pukul ${String(settings.hour).padStart(2, '0')}:${String(settings.minute).padStart(2, '0')} WIB.` });
  }

  try {
    const results = await Promise.all(
      LEDGERS.map(async (ledgerId) => {
        const existing = await prisma.cashLedgerClosing.findUnique({
          where: { ledgerId_closingDate: { ledgerId, closingDate: new Date(`${date}T00:00:00.000Z`) } },
          select: { id: true, closingBalance: true },
        });
        if (existing) {
          const sheetSync = await syncCashLedgerSummary(date, ledgerId);
          return { ledgerId, status: 'already_closed' as const, id: existing.id, closingBalance: existing.closingBalance, sheetSync };
        }

        const row = await closeLedgerDay({
          ledgerId,
          date,
          actorName: 'SYSTEM · tutup buku otomatis',
          note: `Penutupan otomatis tanggal ${settings.day} pukul ${String(settings.hour).padStart(2, '0')}:${String(settings.minute).padStart(2, '0')} WIB.`,
        });
        const sheetSync = await syncCashLedgerSummary(date, ledgerId);
        return { ledgerId, status: 'closed' as const, id: row.id, closingBalance: row.closingBalance, sheetSync };
      })
    );

    await recordAudit({
      action: 'MONTHLY_LEDGER_CLOSE',
      entity: 'cash_ledger_closing',
      entityId: date,
      actorName: 'SYSTEM',
      actorRole: 'SYSTEM',
      metadata: { date, results, cutoff: `${String(settings.hour).padStart(2, '0')}:${String(settings.minute).padStart(2, '0')} Asia/Jakarta`, settings },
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
