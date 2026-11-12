import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { deleteShift, getEmployeeById, listShifts, setShift } from '@/lib/repo/hris.repo';
import { recordAudit } from '@/lib/repo/audit.repo';
import { todayISO } from '@/lib/date';

/**
 * Penjadwalan shift karyawan (PRD G-4) — admin only.
 *
 * GET    /api/v1/hris/shifts?employeeId=&from=YYYY-MM-DD&days=7
 * POST   /api/v1/hris/shifts  { employeeId, date, startTime, endTime, notes? }
 * DELETE /api/v1/hris/shifts?employeeId=&date=YYYY-MM-DD
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const badRequest = (message: string) =>
  NextResponse.json({ success: false, message }, { status: 400 });

export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const employeeId = searchParams.get('employeeId');
  const from = searchParams.get('from') || todayISO();
  const days = Number(searchParams.get('days') || 7);

  if (!employeeId) return badRequest('employeeId wajib diisi.');
  if (!DATE_RE.test(from)) return badRequest('Format tanggal harus YYYY-MM-DD.');
  if (!Number.isInteger(days) || days < 1 || days > 31) {
    return badRequest('days harus 1–31.');
  }

  try {
    const shifts = await listShifts(employeeId, from, days);
    return NextResponse.json({ success: true, employeeId, from, days, shifts });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const body = await req.json();
    const employeeId = String(body.employeeId || '');
    const date = String(body.date || '');
    const startTime = String(body.startTime || '');
    const endTime = String(body.endTime || '');
    const notes = body.notes ? String(body.notes).slice(0, 200) : undefined;

    if (!employeeId) return badRequest('employeeId wajib diisi.');
    if (!DATE_RE.test(date)) return badRequest('Format tanggal harus YYYY-MM-DD.');
    if (!TIME_RE.test(startTime) || !TIME_RE.test(endTime)) {
      return badRequest('Format jam harus HH:MM (24 jam).');
    }
    // Shift malam security berakhir pukul 06:00 pada hari berikutnya.
    const overnight = endTime < startTime;
    if (overnight) {
      if (startTime < '18:00' || endTime > '12:00') {
        return badRequest('Shift lintas hari hanya diizinkan untuk jam malam (mulai ≥18:00, selesai ≤12:00).');
      }
    } else if (endTime <= startTime) {
      return badRequest('Jam selesai harus setelah jam mulai.');
    }

    const employee = await getEmployeeById(employeeId, date);
    if (!employee) {
      return NextResponse.json(
        { success: false, message: 'Karyawan tidak ditemukan.' },
        { status: 404 }
      );
    }

    await setShift(employeeId, date, startTime, endTime, notes);

    const actor = await getActor(req);
    await recordAudit({
      action: 'SHIFT_SET',
      entity: 'employee_shift',
      entityId: employeeId,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { employeeName: employee.nama, date, startTime, endTime, notes },
    });

    const shifts = await listShifts(employeeId, date, 7);
    return NextResponse.json({
      success: true,
      message: `Shift ${employee.nama} pada ${date} disimpan (${startTime}–${endTime}).`,
      shifts,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const employeeId = searchParams.get('employeeId');
  const date = searchParams.get('date');

  if (!employeeId) return badRequest('employeeId wajib diisi.');
  if (!date || !DATE_RE.test(date)) return badRequest('date wajib berformat YYYY-MM-DD.');

  try {
    const employee = await getEmployeeById(employeeId, date);
    if (!employee) {
      return NextResponse.json(
        { success: false, message: 'Karyawan tidak ditemukan.' },
        { status: 404 }
      );
    }

    const count = await deleteShift(employeeId, date);
    if (count === 0) {
      return NextResponse.json(
        { success: false, message: 'Tidak ada shift pada tanggal tersebut.' },
        { status: 404 }
      );
    }

    const actor = await getActor(req);
    await recordAudit({
      action: 'SHIFT_DELETE',
      entity: 'employee_shift',
      entityId: employeeId,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { employeeName: employee.nama, date },
    });

    return NextResponse.json({
      success: true,
      message: `Shift ${employee.nama} pada ${date} dihapus.`,
    });
  } catch (err: any) {
    // Shift yang sudah direferensikan absensi tidak boleh hilang (jejak HRIS).
    if (err?.code === 'P2003' || err?.code === 'SHIFT_HAS_ATTENDANCE') {
      return NextResponse.json(
        { success: false, message: 'Shift sudah memiliki absensi sehingga tidak bisa dihapus.' },
        { status: 409 }
      );
    }
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
