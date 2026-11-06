import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { deleteReview, updateReviewStatus } from '@/lib/repo/review.repo';
import { recordAudit } from '@/lib/repo/audit.repo';

/**
 * PATCH  /api/v1/reviews/:id  { status: 'APPROVED' | 'REJECTED' | 'PENDING' }
 * DELETE /api/v1/reviews/:id
 *
 * Verifikasi ulasan — admin only (PRD v2 §9).
 */

const ALLOWED = new Set(['PENDING', 'APPROVED', 'REJECTED']);

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { id } = await params;

  try {
    const body = await req.json();
    const status = String(body?.status ?? '').toUpperCase();
    if (!ALLOWED.has(status)) {
      return NextResponse.json(
        { success: false, message: 'status harus PENDING, APPROVED, atau REJECTED.' },
        { status: 400 }
      );
    }

    const actor = await getActor(req);
    const updated = await updateReviewStatus(id, status as 'PENDING' | 'APPROVED' | 'REJECTED', actor.name);
    if (!updated) {
      return NextResponse.json({ success: false, message: 'Ulasan tidak ditemukan.' }, { status: 404 });
    }

    await recordAudit({
      action: `REVIEW_${status}`,
      entity: 'review',
      entityId: id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
    });

    return NextResponse.json({ success: true, review: updated });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { id } = await params;

  try {
    const ok = await deleteReview(id);
    if (!ok) {
      return NextResponse.json({ success: false, message: 'Ulasan tidak ditemukan.' }, { status: 404 });
    }

    const actor = await getActor(req);
    await recordAudit({
      action: 'REVIEW_DELETE',
      entity: 'review',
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
