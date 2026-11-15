import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { requireAdminAccess } from '@/lib/auth';
import { getShiftChangeEvidenceById, reviewShiftChangeEvidence } from '@/lib/repo/hris.repo';
import { recordAudit } from '@/lib/repo/audit.repo';

/** PATCH /api/v1/hris/shift-change/[id] — tinjau bukti (admin). */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  const reviewStatus = String(body.reviewStatus ?? '').toUpperCase();
  if (reviewStatus !== 'VERIFIED' && reviewStatus !== 'REJECTED') {
    return NextResponse.json(
      { success: false, message: 'reviewStatus harus VERIFIED atau REJECTED.' },
      { status: 400 }
    );
  }
  const reviewNote = String(body.reviewNote ?? '').trim().slice(0, 500);

  const existing = await getShiftChangeEvidenceById(id);
  if (!existing) {
    return NextResponse.json({ success: false, message: 'Bukti tidak ditemukan.' }, { status: 404 });
  }

  const session = await auth();
  const row = await reviewShiftChangeEvidence(id, {
    reviewStatus,
    reviewedById: session?.user?.id ?? null,
    reviewedByName: session?.user?.name ?? null,
    reviewNote: reviewNote || null,
  });

  await recordAudit({
    action: 'SHIFT_CHANGE_EVIDENCE_REVIEW',
    entity: 'shift_change_evidence',
    entityId: id,
    actorId: session?.user?.id ?? null,
    actorName: session?.user?.name ?? null,
    actorRole: 'ADMIN',
    metadata: {
      reviewStatus,
      reviewNote: reviewNote || null,
      // Verifikasi manual TIDAK mengubah jadwal resmi secara otomatis.
      officialScheduleChanged: false,
    },
  });

  return NextResponse.json({
    success: true,
    row,
    message:
      reviewStatus === 'VERIFIED'
        ? 'Bukti ditandai terverifikasi manual. Jadwal resmi tidak diubah otomatis.'
        : 'Bukti ditolak. Jadwal resmi tidak diubah.',
  });
}
