import { NextResponse } from 'next/server';
import { requireAdminAccess, getActor, clientIp } from '@/lib/auth';
import { createEmployee, listEmployees } from '@/lib/repo/hris.repo';
import { recordAudit } from '@/lib/repo/audit.repo';
import { todayISO } from '@/lib/date';

/**
 * GET  /api/v1/hris/employees?date=YYYY-MM-DD → daftar karyawan + shift (admin)
 * POST /api/v1/hris/employees                  → tambah karyawan (admin)
 *
 * Daftar karyawan memuat nomor telepon → hanya untuk admin (PRD v2 §2).
 */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const date = searchParams.get('date') || todayISO();
  try {
    const employees = await listEmployees(date);
    return NextResponse.json({ success: true, date, employees });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const { nama, phone, posisi, email, password, status, dailyRate } = await req.json();
    if (!nama || !posisi) {
      return NextResponse.json(
        { success: false, message: 'nama dan posisi wajib diisi.' },
        { status: 400 }
      );
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email))) {
      return NextResponse.json({ success: false, message: 'Format email tidak valid.' }, { status: 400 });
    }
    if (password && String(password).length < 8) {
      return NextResponse.json(
        { success: false, message: 'Password minimal 8 karakter.' },
        { status: 400 }
      );
    }
    const employee = await createEmployee({
      nama,
      phone,
      posisi,
      email,
      password,
      status,
      dailyRate: Number(dailyRate) || 0,
    });

    const actor = await getActor(req);
    await recordAudit({
      action: 'EMPLOYEE_CREATE',
      entity: 'employee',
      entityId: employee.id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { nama, posisi, email: email ?? null, status: status ?? 'ACTIVE' },
    });

    return NextResponse.json(
      { success: true, employee, message: 'Karyawan berhasil ditambahkan.' },
      { status: 201 }
    );
  } catch (err: any) {
    if (err?.code === 'PHONE_IN_USE' || err?.code === 'P2002') {
      return NextResponse.json(
        {
          success: false,
          message:
            err?.code === 'P2002'
              ? 'Nomor WhatsApp sudah dipakai akun lain. Gunakan nomor berbeda.'
              : err.message,
        },
        { status: 409 }
      );
    }
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
