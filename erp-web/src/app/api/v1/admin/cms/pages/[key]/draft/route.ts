import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { cmsDocumentSchema, isCmsPageKey } from '@/lib/cms/document';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/repo/audit.repo';

export const runtime = 'nodejs';

async function keyFrom(params: Promise<{ key: string }>) {
  const { key } = await params;
  return isCmsPageKey(key) ? key : null;
}

export async function GET(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  const key = await keyFrom(params);
  if (!key) return NextResponse.json({ success: false, message: 'Halaman CMS tidak valid.' }, { status: 400 });
  const page = await prisma.cmsPage.findUnique({ where: { key }, include: { revisions: { orderBy: { version: 'desc' }, take: 12 } } });
  if (!page) return NextResponse.json({ success: false, message: 'Halaman belum dibuat.' }, { status: 404 });
  return NextResponse.json({ success: true, page });
}

export async function PUT(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  const key = await keyFrom(params);
  if (!key) return NextResponse.json({ success: false, message: 'Halaman CMS tidak valid.' }, { status: 400 });
  try {
    const body = await req.json();
    const parsed = cmsDocumentSchema.safeParse(body.document);
    if (!parsed.success) return NextResponse.json({ success: false, message: 'Struktur konten tidak valid.', issues: parsed.error.flatten() }, { status: 400 });
    const page = await prisma.cmsPage.update({ where: { key }, data: { draft: parsed.data } });
    const actor = await getActor(req);
    await recordAudit({ action: 'CMS_DRAFT_SAVE', entity: 'cms_page', entityId: page.id, actorId: actor.id, actorName: actor.name, actorRole: actor.role, ip: clientIp(req), metadata: { key, sections: parsed.data.sections.length } });
    return NextResponse.json({ success: true, page, message: 'Draft tersimpan.' });
  } catch (error: any) {
    return NextResponse.json({ success: false, message: error.message || 'Gagal menyimpan draft.' }, { status: 400 });
  }
}
