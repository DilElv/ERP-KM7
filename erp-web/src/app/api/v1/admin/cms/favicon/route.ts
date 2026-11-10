import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { FAVICON_MIMES, MAX_FAVICON_BYTES, hasValidFavicon, storeFavicon } from '@/lib/storage';
import { recordAudit } from '@/lib/repo/audit.repo';

export const runtime = 'nodejs';

const EXT_MIME: Record<string, string> = {
  ico: 'image/x-icon',
  png: 'image/png',
  svg: 'image/svg+xml',
};

/** POST /api/v1/admin/cms/favicon — unggah favicon tervalidasi (bukan base64). */
export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  try {
    const form = await req.formData();
    const file = form.get('file');
    if (!file || typeof file === 'string') {
      return NextResponse.json({ success: false, message: 'Berkas favicon wajib diunggah.' }, { status: 400 });
    }
    if (file.size <= 0 || file.size > MAX_FAVICON_BYTES) {
      return NextResponse.json({ success: false, message: 'Ukuran favicon maksimal 512 KB.' }, { status: 400 });
    }
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    const declared = file.type || EXT_MIME[ext] || '';
    const mime = FAVICON_MIMES.includes(declared as (typeof FAVICON_MIMES)[number])
      ? declared
      : EXT_MIME[ext];
    if (!mime || !FAVICON_MIMES.includes(mime as (typeof FAVICON_MIMES)[number])) {
      return NextResponse.json({ success: false, message: 'Format favicon harus ICO, PNG, atau SVG.' }, { status: 400 });
    }
    const data = Buffer.from(await file.arrayBuffer());
    if (!hasValidFavicon(data, mime)) {
      return NextResponse.json({ success: false, message: 'Isi favicon tidak valid atau SVG mengandung konten berbahaya.' }, { status: 400 });
    }
    const url = await storeFavicon(data, mime);
    const actor = await getActor(req);
    await recordAudit({
      action: 'CMS_FAVICON_UPLOAD',
      entity: 'cms_global',
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { url, mime, sizeBytes: file.size },
    });
    return NextResponse.json({ success: true, url, mime }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ success: false, message: error.message || 'Gagal mengunggah favicon.' }, { status: 400 });
  }
}
