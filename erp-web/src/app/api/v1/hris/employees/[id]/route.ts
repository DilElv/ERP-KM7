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
