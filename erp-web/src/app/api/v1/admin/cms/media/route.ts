import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { cmsMediaIsUsed } from '@/lib/cms/repo';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/repo/audit.repo';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  const media = await prisma.cmsMediaAsset.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
  return NextResponse.json({ success: true, media });
}

/** Register hasil upload existing `/api/v1/uploads` as CMS media asset. */
export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  try {
    const body = await req.json();
    const url = String(body.url ?? '').trim().slice(0, 500);
    const mimeType = String(body.mimeType ?? '').trim();
    const sizeBytes = Number(body.sizeBytes ?? 0);
    if (!url || !['image/jpeg', 'image/png', 'image/webp'].includes(mimeType) || !Number.isInteger(sizeBytes) || sizeBytes < 0) {
      return NextResponse.json({ success: false, message: 'Metadata gambar tidak valid.' }, { status: 400 });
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
