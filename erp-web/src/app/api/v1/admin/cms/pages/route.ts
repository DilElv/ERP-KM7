import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { emptyCmsDocument, isCmsPageKey } from '@/lib/cms/document';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/repo/audit.repo';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  const pages = await prisma.cmsPage.findMany({
    select: { key: true, title: true, status: true, publishedAt: true, updatedAt: true },
    orderBy: { key: 'asc' },
  });
  return NextResponse.json({ success: true, pages });
}

export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  try {
    const body = await req.json();
    const key = String(body.key ?? '');
    const title = String(body.title ?? '').trim().slice(0, 120);
    if (!isCmsPageKey(key) || !title) {
      return NextResponse.json({ success: false, message: 'Halaman CMS atau judul tidak valid.' }, { status: 400 });
    }
    const actor = await getActor(req);
    const page = await prisma.cmsPage.create({
      data: { key, title, draft: emptyCmsDocument(title), createdBy: actor.id ?? undefined },
    });
    await recordAudit({ action: 'CMS_PAGE_CREATE', entity: 'cms_page', entityId: page.id, actorId: actor.id, actorName: actor.name, actorRole: actor.role, ip: clientIp(req), metadata: { key, title } });
    return NextResponse.json({ success: true, page }, { status: 201 });
  } catch (error: any) {
    const message = error?.code === 'P2002' ? 'Halaman CMS ini sudah dibuat.' : error.message || 'Gagal membuat halaman.';
    return NextResponse.json({ success: false, message }, { status: 400 });
  }
}
