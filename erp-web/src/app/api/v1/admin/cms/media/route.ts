import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { cmsMediaIsUsed } from '@/lib/cms/repo';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/repo/audit.repo';
import { mediaMetadataSchema, mediaRegistrationSchema } from '@/lib/cms/media';
import { z } from 'zod';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  const params = new URL(req.url).searchParams;
  const page = Math.max(1, Math.min(100000, Number(params.get('page')) || 1));
  const q = (params.get('q') || '').slice(0, 120);
  const kind = params.get('kind');
  const mimeFilter = kind === 'video'
    ? { mimeType: { in: ['video/mp4', 'video/webm'] } }
    : kind === 'image'
      ? { mimeType: { in: ['image/jpeg', 'image/png', 'image/webp'] } }
      : {};
  const where = { ...(q ? { OR: ['title', 'altText', 'caption'].map(key => ({ [key]: { contains: q, mode: 'insensitive' as const } })) } : {}), ...mimeFilter };
  const [media, total] = await prisma.$transaction([
    prisma.cmsMediaAsset.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (Math.floor(page) - 1) * 24, take: 24 }),
    prisma.cmsMediaAsset.count({ where }),
  ]);
  return NextResponse.json({ success: true, media, total });
}

/** Register hasil upload existing `/api/v1/uploads` as CMS media asset. */
export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  try {
    const body = mediaRegistrationSchema.parse(await req.json());
    const { url, mimeType, sizeBytes } = body;
    const isVideo = mimeType.startsWith('video/');
    if (!url || !['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'].includes(mimeType) || !Number.isInteger(sizeBytes) || sizeBytes < 0) {
      return NextResponse.json({ success: false, message: 'Metadata media tidak valid.' }, { status: 400 });
    }
    if (isVideo && sizeBytes > 20 * 1024 * 1024) {
      return NextResponse.json({ success: false, message: 'Ukuran video maksimal 20 MB.' }, { status: 400 });
    }
    if (isVideo && !url.startsWith('/api/v1/uploads/landing/') && !url.startsWith('https://')) {
      return NextResponse.json({ success: false, message: 'Video harus berasal dari unggahan landing atau URL https.' }, { status: 400 });
    }
    const actor = await getActor(req);
    const asset = await prisma.cmsMediaAsset.upsert({
      where: { url },
      update: { title: String(body.title ?? '').trim().slice(0, 120) || null, altText: String(body.altText ?? '').trim().slice(0, 180) || null, caption: String(body.caption ?? '').trim().slice(0, 180) || null },
      create: { url, mimeType, sizeBytes, provider: String(body.provider ?? 'local').slice(0, 40), folder: 'landing', title: String(body.title ?? '').trim().slice(0, 120) || null, altText: String(body.altText ?? '').trim().slice(0, 180) || null, caption: String(body.caption ?? '').trim().slice(0, 180) || null, createdBy: actor.id ?? undefined },
    });
    await recordAudit({ action: 'CMS_MEDIA_REGISTER', entity: 'cms_media_asset', entityId: asset.id, actorId: actor.id, actorName: actor.name, actorRole: actor.role, ip: clientIp(req), metadata: { url: asset.url, mimeType } });
    return NextResponse.json({ success: true, asset }, { status: 201 });
  } catch (error: any) { return NextResponse.json({ success: false, message: error.message || 'Gagal menyimpan media.' }, { status: 400 }); }
}

export async function PATCH(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  try {
    const { id, ...data } = mediaMetadataSchema.extend({ id: z.string().min(1).max(100) }).parse(await req.json());
    const asset = await prisma.cmsMediaAsset.update({ where: { id }, data });
    const actor = await getActor(req);
    await recordAudit({ action: 'CMS_MEDIA_UPDATE', entity: 'cms_media_asset', entityId: id, actorId: actor.id, actorName: actor.name, actorRole: actor.role, ip: clientIp(req) });
    return NextResponse.json({ success: true, asset });
  } catch { return NextResponse.json({ success: false, message: 'Metadata tidak valid atau media tidak ditemukan.' }, { status: 400 }); }
}

export async function DELETE(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return NextResponse.json({ success: false, message: 'ID media wajib diisi.' }, { status: 400 });
  const asset = await prisma.cmsMediaAsset.findUnique({ where: { id } });
  if (!asset) return NextResponse.json({ success: false, message: 'Media tidak ditemukan.' }, { status: 404 });
  if (await cmsMediaIsUsed(asset.url)) return NextResponse.json({ success: false, message: 'Media masih dipakai oleh draft atau konten published.' }, { status: 409 });
  await prisma.cmsMediaAsset.delete({ where: { id } });
  return NextResponse.json({ success: true, message: 'Referensi media dihapus. File asli tidak dihapus otomatis.' });
}
