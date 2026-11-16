import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { recordAudit } from '@/lib/repo/audit.repo';
import { todayISO } from '@/lib/date';
import {
  closeLedgerDay,
  listLedgerClosings,
  reopenLedgerDay,
  type CashLedgerCode,
} from '@/lib/repo/finance.repo';
import { syncCashLedgerSummary } from '@/modules/automation/sheets-sync.service';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const asLedger = (value: unknown): CashLedgerCode =>
  String(value ?? '').toUpperCase() === 'KAS_PARKIR' ? 'KAS_PARKIR' : 'KAS_LAPANGAN';

/** GET /api/v1/finance/closings?start=&end= */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const today = todayISO();
  const start = searchParams.get('start') || today;
  const end = searchParams.get('end') || start;
  if (!DATE_RE.test(start) || !DATE_RE.test(end) || start > end) {
    return NextResponse.json({ success: false, message: 'Rentang tanggal tidak valid.' }, { status: 400 });
  }
  try {
    const rows = await listLedgerClosings(start, end);
    return NextResponse.json({ success: true, range: { start, end }, rows });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

/** POST /api/v1/finance/closings { ledgerId, date, note? } */
export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const body = await req.json();
    const ledgerId = asLedger(body?.ledgerId);
    const date = String(body?.date ?? todayISO());
    const note = body?.note ? String(body.note) : undefined;
    if (!DATE_RE.test(date)) {
      return NextResponse.json({ success: false, message: 'Format tanggal harus YYYY-MM-DD.' }, { status: 400 });
    }
    const actor = await getActor(req);
    const row = await closeLedgerDay({
      ledgerId,
      date,
      note,
      actorId: actor.id ?? undefined,
      actorName: actor.name,
    });
    const sheetSync = await syncCashLedgerSummary(date, ledgerId);
    await recordAudit({
      action: 'LEDGER_CLOSE',
      entity: 'cash_ledger_closing',
      entityId: row.id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { ledgerId, date, closingBalance: row.closingBalance },
    });
    return NextResponse.json({ success: true, row, sheetSync, message: 'Tutup buku berhasil. Saldo akhir tercatat.' }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 400 });
  }
}

/** DELETE /api/v1/finance/closings?ledgerId=&date= (buka kembali) */
export async function DELETE(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const ledgerId = asLedger(searchParams.get('ledgerId'));
  const date = searchParams.get('date') ?? '';
  if (!DATE_RE.test(date)) {
    return NextResponse.json({ success: false, message: 'Tanggal tidak valid.' }, { status: 400 });
  }
  try {
    const ok = await reopenLedgerDay(ledgerId, date);
    if (!ok) return NextResponse.json({ success: false, message: 'Tutup buku tidak ditemukan.' }, { status: 404 });
    const sheetSync = await syncCashLedgerSummary(date, ledgerId);
    const actor = await getActor(req);
    await recordAudit({
      action: 'LEDGER_REOPEN',
      entity: 'cash_ledger_closing',
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { ledgerId, date },
    });
    return NextResponse.json({ success: true, sheetSync, message: 'Tutup buku dibuka kembali.' });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
