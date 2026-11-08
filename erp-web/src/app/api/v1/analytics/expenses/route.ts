import { NextResponse } from 'next/server';
import { requireAdminAccess, getActor, clientIp } from '@/lib/auth';
import { todayISO } from '@/lib/date';
import {
  createExpense,
  deleteExpense,
  getExpensesByDate,
  getExpensesInRange,
  updateExpense,
} from '@/lib/repo/expense.repo';
import { recordAudit } from '@/lib/repo/audit.repo';

/**
 * /api/v1/analytics/expenses — pencatatan pengeluaran (PRD v2 §7).
 *
 * GET  ?date=YYYY-MM-DD            → daftar pengeluaran satu hari
 * GET  ?start=&end=                → daftar pengeluaran satu rentang
 * POST { kategori, deskripsi, nominal, tanggal?, metode?, status?, bukti? }
 * DELETE ?id=...                   → hapus (koreksi pencatatan)
 *
 * Semua akses wajib admin (sesi atau API key).
 */

const CATEGORIES = new Set(['OPERASIONAL', 'GAJI', 'LISTRIK', 'PERAWATAN', 'LAINNYA']);
const METHODS = new Set(['TUNAI', 'TRANSFER', 'QRIS']);
const LEDGERS = new Set(['KAS_PARKIR', 'KAS_LAPANGAN']);

export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const start = searchParams.get('start');
  const end = searchParams.get('end');
  const date = searchParams.get('date') || todayISO();

  try {
    const rows =
      start && end
        ? await getExpensesInRange(start, end)
        : await getExpensesByDate(date);

    const total = rows.reduce((acc, r) => acc + (r.status === 'VERIFIED' ? r.nominal : 0), 0);
    return NextResponse.json({ success: true, rows, total });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const body = await req.json();
    const kategori = String(body?.kategori ?? '').toUpperCase();
    const deskripsi = String(body?.deskripsi ?? '').trim();
    const nominal = Number(body?.nominal);
    const metode = String(body?.metode ?? 'TUNAI').toUpperCase();
    const status = String(body?.status ?? 'VERIFIED').toUpperCase();
    const ledgerCode = String(body?.ledgerCode ?? 'KAS_LAPANGAN').toUpperCase();
    const tanggal = body?.tanggal ? String(body.tanggal) : todayISO();

    if (!CATEGORIES.has(kategori)) {
      return NextResponse.json(
        { success: false, message: 'Kategori pengeluaran tidak valid.' },
        { status: 400 }
      );
    }
    if (!deskripsi) {
      return NextResponse.json(
        { success: false, message: 'Deskripsi pengeluaran wajib diisi.' },
        { status: 400 }
      );
    }
    if (!Number.isFinite(nominal) || nominal <= 0) {
      return NextResponse.json(
        { success: false, message: 'Nominal harus angka lebih dari 0.' },
        { status: 400 }
      );
    }
    if (!METHODS.has(metode)) {
      return NextResponse.json(
        { success: false, message: 'Metode harus TUNAI, TRANSFER, atau QRIS.' },
        { status: 400 }
      );
    }
    if (!LEDGERS.has(ledgerCode)) {
      return NextResponse.json(
        { success: false, message: 'Buku kas harus KAS_PARKIR atau KAS_LAPANGAN.' },
        { status: 400 }
      );
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
      return NextResponse.json(
        { success: false, message: 'Format tanggal harus YYYY-MM-DD.' },
        { status: 400 }
      );
    }

    const row = await createExpense({
      kategori,
      deskripsi,
      nominal: Math.round(nominal),
      tanggal,
      metode,
      status: status === 'PENDING' ? 'PENDING' : 'VERIFIED',
      ledgerCode,
      aktorName: body?.aktorName ? String(body.aktorName) : 'ADMIN',
      bukti: body?.bukti ? String(body.bukti) : undefined,
    });

    const actor = await getActor(req);
    await recordAudit({
      action: 'EXPENSE_CREATE',
      entity: 'expense',
      entityId: row.id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { kategori, nominal: row.nominal, metode, tanggal },
    });

    return NextResponse.json({ success: true, row }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const body = await req.json();
    const id = String(body?.id ?? '').trim();
    if (!id) {
      return NextResponse.json({ success: false, message: 'ID pengeluaran wajib.' }, { status: 400 });
    }

    const patch: {
      kategori?: string;
      deskripsi?: string;
      nominal?: number;
      metode?: string;
      status?: string;
      ledgerCode?: string;
      tanggal?: string;
      bukti?: string;
    } = {};

    if (body?.kategori !== undefined) {
      const kategori = String(body.kategori).toUpperCase();
      if (!CATEGORIES.has(kategori)) {
        return NextResponse.json({ success: false, message: 'Kategori pengeluaran tidak valid.' }, { status: 400 });
      }
      patch.kategori = kategori;
    }
    if (body?.deskripsi !== undefined) {
      const deskripsi = String(body.deskripsi).trim();
      if (!deskripsi) {
        return NextResponse.json({ success: false, message: 'Deskripsi wajib diisi.' }, { status: 400 });
      }
      patch.deskripsi = deskripsi;
    }
    if (body?.nominal !== undefined) {
      const nominal = Number(body.nominal);
      if (!Number.isFinite(nominal) || nominal <= 0) {
        return NextResponse.json({ success: false, message: 'Nominal harus lebih dari 0.' }, { status: 400 });
      }
      patch.nominal = Math.round(nominal);
    }
    if (body?.metode !== undefined) {
      const metode = String(body.metode).toUpperCase();
      if (!METHODS.has(metode)) {
        return NextResponse.json({ success: false, message: 'Metode tidak valid.' }, { status: 400 });
      }
      patch.metode = metode;
    }
    if (body?.status !== undefined) {
      patch.status = String(body.status).toUpperCase() === 'PENDING' ? 'PENDING' : 'VERIFIED';
    }
    if (body?.ledgerCode !== undefined) {
      const ledgerCode = String(body.ledgerCode).toUpperCase();
      if (!LEDGERS.has(ledgerCode)) {
        return NextResponse.json({ success: false, message: 'Buku kas tidak valid.' }, { status: 400 });
      }
      patch.ledgerCode = ledgerCode;
    }
    if (body?.tanggal !== undefined) {
      const tanggal = String(body.tanggal);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
        return NextResponse.json({ success: false, message: 'Format tanggal harus YYYY-MM-DD.' }, { status: 400 });
      }
      patch.tanggal = tanggal;
    }
    if (body?.bukti !== undefined) patch.bukti = String(body.bukti) || undefined;

    const row = await updateExpense(id, patch);
    if (!row) {
      return NextResponse.json({ success: false, message: 'Data tidak ditemukan.' }, { status: 404 });
    }

    const actor = await getActor(req);
    await recordAudit({
      action: 'EXPENSE_UPDATE',
      entity: 'expense',
      entityId: id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: patch,
    });

    return NextResponse.json({ success: true, row });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) {
    return NextResponse.json({ success: false, message: 'Parameter id wajib.' }, { status: 400 });
  }

  try {
    const ok = await deleteExpense(id);
    if (!ok) {
      return NextResponse.json({ success: false, message: 'Data tidak ditemukan.' }, { status: 404 });
    }

    const actor = await getActor(req);
    await recordAudit({
      action: 'EXPENSE_DELETE',
      entity: 'expense',
      entityId: id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
