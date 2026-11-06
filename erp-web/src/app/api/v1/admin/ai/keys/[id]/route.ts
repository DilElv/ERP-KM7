import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { recordAudit } from '@/lib/repo/audit.repo';
import { deleteAiKey, updateAiKeyAction } from '@/lib/ai-keys';

export const runtime = 'nodejs';

/** PATCH /api/v1/admin/ai/keys/:id — aktifkan, nonaktifkan, atau jadikan utama. */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { id } = await params;
  let body: { action?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, message: 'Body JSON tidak valid.' }, { status: 400 });
  }

  const action = String(body.action ?? '');
  if (!['activate', 'disable', 'make_primary'].includes(action)) {
    return NextResponse.json({ success: false, message: 'Aksi tidak valid.' }, { status: 400 });
  }

  try {
    const key = await updateAiKeyAction(id, action as 'activate' | 'disable' | 'make_primary');
    if (!key) {
      return NextResponse.json({ success: false, message: 'Key tidak ditemukan.' }, { status: 404 });
    }

    const actor = await getActor(req);
    await recordAudit({
      action: 'AI_KEY_UPDATE',
      entity: 'ai_provider_key',
      entityId: id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { action, label: key.label },
    });

    return NextResponse.json({ success: true, key, message: 'Status key diperbarui.' });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

/** DELETE /api/v1/admin/ai/keys/:id */
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { id } = await params;
  try {
    const deleted = await deleteAiKey(id);
    if (!deleted) {
      return NextResponse.json({ success: false, message: 'Key tidak ditemukan.' }, { status: 404 });
    }

    const actor = await getActor(req);
    await recordAudit({
      action: 'AI_KEY_DELETE',
      entity: 'ai_provider_key',
      entityId: id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
    });

    return NextResponse.json({ success: true, message: 'Key dihapus.' });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
