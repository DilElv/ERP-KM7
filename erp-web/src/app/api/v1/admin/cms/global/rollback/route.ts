import { NextResponse } from 'next/server';
import { z } from 'zod';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { restoreGlobalCmsRevision } from '@/lib/cms/global-repo';
import { recordAudit } from '@/lib/repo/audit.repo';

/** POST /api/v1/admin/cms/global/rollback — restore a snapshot to draft only. */
export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  try {
    const { version } = z.object({ version: z.number().int().positive() }).parse(await req.json());
    const actor = await getActor(req);
    const document = await restoreGlobalCmsRevision(version, actor.name);
    if (!document) return NextResponse.json({ success: false, message: 'Revision tidak ditemukan.' }, { status: 404 });
    await recordAudit({ action: 'CMS_GLOBAL_ROLLBACK', entity: 'cms_global', actorId: actor.id, actorName: actor.name, actorRole: actor.role, ip: clientIp(req), metadata: { version } });
    return NextResponse.json({ success: true, document, message: 'Revision dipulihkan ke draft. Publish untuk menayangkan.' });
  } catch {
    return NextResponse.json({ success: false, message: 'Versi revision tidak valid.' }, { status: 400 });
  }
}
