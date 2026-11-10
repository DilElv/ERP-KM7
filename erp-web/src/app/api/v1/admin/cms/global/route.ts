import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminAccess, getActor, clientIp } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { globalCmsSchema } from '@/lib/cms/global';
import { getGlobalCms, getGlobalCmsRevisions, pushGlobalCmsRevision } from '@/lib/cms/global-repo';
import { recordAudit } from '@/lib/repo/audit.repo';

export async function GET(req: Request) {
  const denied = await requireAdminAccess(req); if (denied) return denied;
  const [draft, revisions, published] = await Promise.all([
    getGlobalCms('draft'),
    getGlobalCmsRevisions(),
    getGlobalCms('published'),
  ]);
  return NextResponse.json({
    success: true,
    draft: draft || globalCmsSchema.parse({}),
    revisions: revisions.map(({ version, savedAt, actor }) => ({ version, savedAt, actor })),
    published: Boolean(published),
  });
}

export async function PUT(req: Request) {
  const denied = await requireAdminAccess(req); if (denied) return denied;
  try {
    const { document, publish } = z.object({ document: globalCmsSchema, publish: z.boolean().default(false) }).parse(await req.json());
    const actor = await getActor(req);
    const previous = await getGlobalCms('draft');
    if (JSON.stringify(previous) !== JSON.stringify(document)) {
      await pushGlobalCmsRevision(previous, actor.name);
    }
    const value = JSON.stringify(document);
    await prisma.$transaction(
      (publish ? ['cms_global_draft', 'cms_global_published'] : ['cms_global_draft']).map((key) =>
        prisma.systemSetting.upsert({ where: { key }, create: { key, value }, update: { value } })
      )
    );
    await recordAudit({ action: publish ? 'CMS_GLOBAL_PUBLISH' : 'CMS_GLOBAL_DRAFT', entity: 'cms_global', actorId: actor.id, actorName: actor.name, actorRole: actor.role, ip: clientIp(req) });
    return NextResponse.json({ success: true });
  } catch { return NextResponse.json({ success: false, message: 'Pengaturan tidak valid atau gagal disimpan.' }, { status: 400 }); }
}
