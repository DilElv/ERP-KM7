import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { recordAudit } from '@/lib/repo/audit.repo';
import {
  createPayroll,
  deletePayroll,
  listPayrolls,
  updatePayroll,
} from '@/lib/repo/payroll.repo';
import { todayISO } from '@/lib/date';

const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

const asNonNegative = (value: unknown, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : fallback;
};

/** GET /api/v1/hris/payrolls?period=YYYY-MM&employeeId=... */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const period = searchParams.get('period') || todayISO().slice(0, 7);
  const employeeId = searchParams.get('employeeId') || undefined;
  if (!PERIOD_RE.test(period)) {
    return NextResponse.json(
      { success: false, message: 'Format periode harus YYYY-MM.' },
      { status: 400 }
    );
  }

  try {
    const rows = await listPayrolls(period, employeeId);
    const totals = rows.reduce(
      (acc, row) => {
        acc.net += row.netAmount;
        if (row.status === 'PAID') acc.paid += row.netAmount;
        else acc.pending += row.netAmount;
        return acc;
      },
      { net: 0, paid: 0, pending: 0 }
    );
    return NextResponse.json({ success: true, period, rows, totals });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const body = await req.json();
    const employeeId = String(body?.employeeId ?? '').trim();
    const period = String(body?.period ?? todayISO().slice(0, 7));
    if (!employeeId) {
      return NextResponse.json({ success: false, message: 'Karyawan wajib dipilih.' }, { status: 400 });
    }
    if (!PERIOD_RE.test(period)) {
      return NextResponse.json({ success: false, message: 'Format periode harus YYYY-MM.' }, { status: 400 });
    }
    const actor = await getActor(req);
    const row = await createPayroll({
      employeeId,
      period,
      baseSalary: asNonNegative(body?.baseSalary),
      allowance: asNonNegative(body?.allowance),
      deduction: asNonNegative(body?.deduction),
      bpjsKesehatan: asNonNegative(body?.bpjsKesehatan),
      bpjsKetenagakerjaan: asNonNegative(body?.bpjsKetenagakerjaan),
      taxPph21: asNonNegative(body?.taxPph21),
      workDays: Math.round(asNonNegative(body?.workDays)),
      ledgerCode: String(body?.ledgerCode ?? '').toUpperCase() === 'KAS_PARKIR' ? 'KAS_PARKIR' : 'KAS_LAPANGAN',
      note: body?.note ? String(body.note) : undefined,
      createdBy: actor.name,
    });

    await recordAudit({
      action: 'PAYROLL_CREATE',
      entity: 'payroll',
      entityId: row.id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { employeeId, period, netAmount: row.netAmount },
    });

    return NextResponse.json({ success: true, row }, { status: 201 });
  } catch (err: any) {
    if (err?.code === 'P2002') {
      return NextResponse.json(
        { success: false, message: 'Payroll karyawan untuk periode ini sudah ada.' },
        { status: 409 }
      );
    }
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
      return NextResponse.json({ success: false, message: 'ID payroll wajib.' }, { status: 400 });
    }
    const actor = await getActor(req);
    const row = await updatePayroll(
      id,
      {
        ...(body?.baseSalary !== undefined ? { baseSalary: asNonNegative(body.baseSalary) } : {}),
        ...(body?.allowance !== undefined ? { allowance: asNonNegative(body.allowance) } : {}),
        ...(body?.deduction !== undefined ? { deduction: asNonNegative(body.deduction) } : {}),
        ...(body?.bpjsKesehatan !== undefined ? { bpjsKesehatan: asNonNegative(body.bpjsKesehatan) } : {}),
        ...(body?.bpjsKetenagakerjaan !== undefined ? { bpjsKetenagakerjaan: asNonNegative(body.bpjsKetenagakerjaan) } : {}),
        ...(body?.taxPph21 !== undefined ? { taxPph21: asNonNegative(body.taxPph21) } : {}),
        ...(body?.workDays !== undefined ? { workDays: Math.round(asNonNegative(body.workDays)) } : {}),
        ...(body?.ledgerCode !== undefined
          ? { ledgerCode: String(body.ledgerCode).toUpperCase() === 'KAS_PARKIR' ? 'KAS_PARKIR' : 'KAS_LAPANGAN' }
          : {}),
        ...(body?.note !== undefined ? { note: String(body.note) } : {}),
        ...(body?.status !== undefined
          ? { status: String(body.status).toUpperCase() === 'PAID' ? 'PAID' : 'PENDING' }
          : {}),
      },
      { name: actor.name }
    );
    if (!row) {
      return NextResponse.json({ success: false, message: 'Payroll tidak ditemukan.' }, { status: 404 });
    }

    await recordAudit({
      action: row.status === 'PAID' ? 'PAYROLL_PAID' : 'PAYROLL_UPDATE',
      entity: 'payroll',
      entityId: row.id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { employeeId: row.employeeId, period: row.period, netAmount: row.netAmount },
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
    return NextResponse.json({ success: false, message: 'ID payroll wajib.' }, { status: 400 });
  }

  try {
    const ok = await deletePayroll(id);
    if (!ok) {
      return NextResponse.json({ success: false, message: 'Payroll tidak ditemukan.' }, { status: 404 });
    }
    const actor = await getActor(req);
    await recordAudit({
      action: 'PAYROLL_DELETE',
      entity: 'payroll',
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
