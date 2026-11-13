import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { updateEmployee, deleteEmployeePermanently } from '@/lib/repo/hris.repo';
import { recordAudit } from '@/lib/repo/audit.repo';

/**
 * PATCH /api/v1/hris/employees/:id
 * Perbarui data karyawan (admin). Body: { nama?, phone?, posisi?, status? }
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const { id } = await params;
    const body = await req.json();
    if (body.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(body.email))) {
      return NextResponse.json({ success: false, message: 'Format email tidak valid.' }, { status: 400 });
    }
    if (body.password && String(body.password).length < 8) {
      return NextResponse.json(
        { success: false, message: 'Password minimal 8 karakter.' },
        { status: 400 }
      );
    }
    const employee = await updateEmployee(id, body);

    const actor = await getActor(req);
    await recordAudit({
      action: 'EMPLOYEE_UPDATE',
      entity: 'employee',
      entityId: id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: body,
    });

    return NextResponse.json({ success: true, employee, message: 'Data karyawan diperbarui.' });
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
    return NextResponse.json({ success: false, message: err.message }, { status: 400 });
  }
}

/**
 * DELETE /api/v1/hris/employees/:id
 * Default: soft delete (nonaktifkan). `?permanent=true`: hapus permanen hanya
 * bila belum ada riwayat shift/absensi/payroll dan akun bukan ADMIN.
 */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const url = new URL(req.url);
  const permanent = url.searchParams.get('permanent') === 'true';

  try {
    const { id } = await params;
    if (permanent) {
      const employee = await deleteEmployeePermanently(id);
      const actor = await getActor(req);
      await recordAudit({
        action: 'EMPLOYEE_DELETE',
        entity: 'employee',
        entityId: id,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        ip: clientIp(req),
        metadata: { nama: employee.nama, mode: 'permanent' },
      });
      return NextResponse.json({
        success: true,
        message: `${employee.nama} dihapus permanen.`,
      });
    }

    const employee = await updateEmployee(id, { status: 'INACTIVE' });
    const actor = await getActor(req);
    await recordAudit({
      action: 'EMPLOYEE_ARCHIVE',
      entity: 'employee',
      entityId: id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { nama: employee.nama, reason: 'Soft delete dari HRIS' },
    });
    return NextResponse.json({ success: true, employee, message: `${employee.nama} dinonaktifkan. Riwayat tetap tersimpan.` });
  } catch (err: any) {
    const code = err?.code as string | undefined;
    if (code === 'EMPLOYEE_NOT_FOUND') {
      return NextResponse.json({ success: false, message: err.message }, { status: 404 });
    }
    if (code === 'EMPLOYEE_HAS_HISTORY' || code === 'EMPLOYEE_IS_ADMIN' || code === 'P2003') {
      return NextResponse.json(
        {
          success: false,
          message:
            code === 'P2003'
              ? 'Karyawan masih terhubung dengan data lain sehingga tidak dapat dihapus permanen. Gunakan Nonaktifkan.'
              : err.message,
        },
        { status: 409 }
      );
    }
    return NextResponse.json({ success: false, message: err.message }, { status: 400 });
  }
}
