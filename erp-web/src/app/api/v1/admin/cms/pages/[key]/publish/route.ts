import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { cmsDocumentSchema, isCmsPageKey } from '@/lib/cms/document';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/repo/audit.repo';

export const runtime = 'nodejs';

export async function POST(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  const { key } = await params;
  if (!isCmsPageKey(key)) return NextResponse.json({ success: false, message: 'Halaman CMS tidak valid.' }, { status: 400 });
  const actor = await getActor(req);
  try {
    const page = await prisma.$transaction(async (tx) => {
      const current = await tx.cmsPage.findUnique({ where: { key } });
      if (!current) throw new Error('Halaman belum dibuat.');
      const parsed = cmsDocumentSchema.safeParse(current.draft);
      if (!parsed.success) throw new Error('Draft tidak valid dan tidak dapat dipublikasikan.');
      const latest = await tx.cmsRevision.aggregate({ where: { pageId: current.id }, _max: { version: true } });
      const version = (latest._max.version ?? 0) + 1;
      const updated = await tx.cmsPage.update({ where: { id: current.id }, data: { published: parsed.data, status: 'PUBLISHED', publishedAt: new Date(), publishedBy: actor.id ?? undefined } });
      await tx.cmsRevision.create({ data: { pageId: current.id, version, snapshot: parsed.data, publishedBy: actor.id ?? undefined } });
      return { updated, version, sections: parsed.data.sections.length };
    });
    revalidatePath(({ home: '/', about: '/tentang', facilities: '/fasilitas', location: '/lokasi', reviews: '/ulasan' } as const)[key]);
    await recordAudit({ action: 'CMS_PUBLISH', entity: 'cms_page', entityId: page.updated.id, actorId: actor.id, actorName: actor.name, actorRole: actor.role, ip: clientIp(req), metadata: { key, version: page.version, sections: page.sections } });
    return NextResponse.json({ success: true, page: page.updated, message: `Versi ${page.version} dipublikasikan.` });
  } catch (error: any) {
    return NextResponse.json({ success: false, message: error.message || 'Gagal mempublikasikan.' }, { status: 400 });
  }
}
