import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { recordAudit } from '@/lib/repo/audit.repo';
import { todayISO } from '@/lib/date';
import {
  createLedgerTransfer,
  deleteLedgerTransfer,
  getCashLedgerSummary,
  getLedgerOpeningBalance,
  listLedgerTransfers,
  type CashLedgerCode,
} from '@/lib/repo/finance.repo';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const asLedger = (value: unknown): CashLedgerCode =>
  String(value ?? '').toUpperCase() === 'KAS_PARKIR' ? 'KAS_PARKIR' : 'KAS_LAPANGAN';

/** GET /api/v1/finance/transfers?start=&end= */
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
    const rows = await listLedgerTransfers(start, end);
    return NextResponse.json({ success: true, range: { start, end }, rows });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

/** POST /api/v1/finance/transfers { fromLedger, toLedger, amount, description, transferDate? } */
export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const body = await req.json();
    const fromLedger = asLedger(body?.fromLedger);
    const toLedger = asLedger(body?.toLedger);
    const amount = Math.round(Number(body?.amount));
    const description = String(body?.description ?? '').trim();
    const transferDate = String(body?.transferDate ?? todayISO());

    if (fromLedger === toLedger) {
      return NextResponse.json({ success: false, message: 'Buku kas asal dan tujuan harus berbeda.' }, { status: 400 });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ success: false, message: 'Nominal transfer harus lebih dari 0.' }, { status: 400 });
    }
    if (!description) {
      return NextResponse.json({ success: false, message: 'Keterangan transfer wajib diisi.' }, { status: 400 });
    }
    if (!DATE_RE.test(transferDate)) {
      return NextResponse.json({ success: false, message: 'Format tanggal harus YYYY-MM-DD.' }, { status: 400 });
    }

    // Cegah transfer melebihi saldo berjalan buku kas asal pada tanggal tersebut.
    const [opening, daySummary] = await Promise.all([
      getLedgerOpeningBalance(fromLedger, transferDate),
      getCashLedgerSummary(transferDate, transferDate),
    ]);
    const day = daySummary.find((row) => row.ledgerId === fromLedger);
    if (!day) return NextResponse.json({ success: false, message: 'Buku kas asal tidak ditemukan.' }, { status: 404 });
    const available = opening + day.income - day.expense + day.transferIn - day.transferOut;
    if (amount > available) {
      return NextResponse.json(
        {
          success: false,
          message: `Saldo ${fromLedger === 'KAS_PARKIR' ? 'Kas Parkir' : 'Kas Lapangan'} tidak cukup. Saldo berjalan: Rp ${available.toLocaleString('id-ID')}.`,
        },
        { status: 400 }
      );
    }

    const actor = await getActor(req);
    const row = await createLedgerTransfer({
      fromLedger,
      toLedger,
      amount,
      description,
      transferDate,
      actorId: actor.id ?? undefined,
      actorName: actor.name,
    });

    await recordAudit({
      action: 'LEDGER_TRANSFER_CREATE',
      entity: 'cash_ledger_transfer',
      entityId: row.id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { fromLedger, toLedger, amount, transferDate, description },
    });

    return NextResponse.json({ success: true, row, message: 'Transfer antar buku kas dicatat.' }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 400 });
  }
}

/** DELETE /api/v1/finance/transfers?id= */
export async function DELETE(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) return NextResponse.json({ success: false, message: 'Parameter id wajib.' }, { status: 400 });

  try {
    const ok = await deleteLedgerTransfer(id);
    if (!ok) return NextResponse.json({ success: false, message: 'Transfer tidak ditemukan.' }, { status: 404 });
    const actor = await getActor(req);
    await recordAudit({
      action: 'LEDGER_TRANSFER_DELETE',
      entity: 'cash_ledger_transfer',
      entityId: id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
    });
    return NextResponse.json({ success: true, message: 'Transfer dihapus.' });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
