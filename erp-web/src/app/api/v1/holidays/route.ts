import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { addHoliday, deleteHoliday, listHolidays } from '@/lib/repo/holiday.repo';
import { recordAudit } from '@/lib/repo/audit.repo';

/**
 * /api/v1/holidays — kelola hari libur (admin), PRD v2 §3.
 * Tanggal libur memakai tarif WEEKEND_HOLIDAY.
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const rows = await listHolidays();
    return NextResponse.json({ success: true, rows });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const body = await req.json();
    const date = String(body?.date ?? '').trim();
    const name = String(body?.name ?? '').trim();

    if (!DATE_RE.test(date)) {
      return NextResponse.json(
        { success: false, message: 'Tanggal harus berformat YYYY-MM-DD.' },
        { status: 400 }
      );
    }
    if (name.length < 3) {
      return NextResponse.json(
        { success: false, message: 'Nama hari libur minimal 3 karakter.' },
        { status: 400 }
      );
    }

    const row = await addHoliday(date, name);

    const actor = await getActor(req);
    await recordAudit({
      action: 'HOLIDAY_SET',
      entity: 'holiday',
      entityId: row.id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { date, name },
    });

    return NextResponse.json({ success: true, row }, { status: 201 });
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
    const ok = await deleteHoliday(id);
    if (!ok) {
      return NextResponse.json({ success: false, message: 'Data tidak ditemukan.' }, { status: 404 });
    }

    const actor = await getActor(req);
    await recordAudit({
      action: 'HOLIDAY_DELETE',
      entity: 'holiday',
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
