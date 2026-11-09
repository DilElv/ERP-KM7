import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { cmsDocumentSchema, isCmsPageKey } from '@/lib/cms/document';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/repo/audit.repo';
import { Prisma } from '@prisma/client';

export const runtime = 'nodejs';

/** Menyalin snapshot revision ke draft. Publish tetap butuh tindakan eksplisit. */
export async function POST(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  const { key } = await params;
  if (!isCmsPageKey(key)) return NextResponse.json({ success: false, message: 'Halaman CMS tidak valid.' }, { status: 400 });
  try {
    const { version } = await req.json();
    if (!Number.isInteger(version)) return NextResponse.json({ success: false, message: 'Versi revision tidak valid.' }, { status: 400 });
    const page = await prisma.cmsPage.findUnique({ where: { key } });
    if (!page) return NextResponse.json({ success: false, message: 'Halaman belum dibuat.' }, { status: 404 });
    const revision = await prisma.cmsRevision.findUnique({ where: { pageId_version: { pageId: page.id, version } } });
    if (!revision || !cmsDocumentSchema.safeParse(revision.snapshot).success) return NextResponse.json({ success: false, message: 'Snapshot revision tidak ditemukan atau tidak valid.' }, { status: 404 });
    await prisma.cmsPage.update({ where: { id: page.id }, data: { draft: revision.snapshot as Prisma.InputJsonValue } });
    const actor = await getActor(req);
    await recordAudit({ action: 'CMS_DRAFT_ROLLBACK', entity: 'cms_page', entityId: page.id, actorId: actor.id, actorName: actor.name, actorRole: actor.role, ip: clientIp(req), metadata: { key, version } });
    return NextResponse.json({ success: true, document: revision.snapshot, message: `Revision ${version} dipulihkan ke draft. Publish untuk menayangkan.` });
  } catch (error: any) {
    return NextResponse.json({ success: false, message: error.message || 'Gagal memulihkan revision.' }, { status: 400 });
  }
}
