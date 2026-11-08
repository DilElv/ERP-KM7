import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { updateEmployee } from '@/lib/repo/hris.repo';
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
    return NextResponse.json({ success: false, message: err.message }, { status: 400 });
  }
}

/**
 * Soft delete: jejak shift/absensi dan transaksi karyawan tidak dihapus.
 * Akun serta profil dibuat nonaktif dan masih dapat diaktifkan kembali Admin.
 */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const { id } = await params;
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
    return NextResponse.json({ success: false, message: err.message }, { status: 400 });
  }
}
