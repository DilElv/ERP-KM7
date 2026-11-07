import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { isLandingSection } from '@/lib/landing-cms';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/repo/audit.repo';

export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  const media = await prisma.landingMedia.findMany({ orderBy: [{ section: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }] });
  return NextResponse.json({ success: true, media });
}

export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  try {
    const body = await req.json();
    if (!isLandingSection(body.section) || !String(body.title ?? '').trim() || !String(body.imageUrl ?? '').trim()) {
      return NextResponse.json({ success: false, message: 'Section, judul, dan gambar wajib diisi.' }, { status: 400 });
    }
    const media = await prisma.landingMedia.create({ data: { section: body.section, title: String(body.title).trim().slice(0, 100), subtitle: String(body.subtitle ?? '').trim().slice(0, 180) || null, imageUrl: String(body.imageUrl).trim().slice(0, 500), altText: String(body.altText ?? '').trim().slice(0, 180) || null, sortOrder: Number.isInteger(Number(body.sortOrder)) ? Number(body.sortOrder) : 0 } });
    const actor = await getActor(req);
    await recordAudit({ action: 'LANDING_MEDIA_CREATE', entity: 'landing_media', entityId: media.id, actorId: actor.id, actorName: actor.name, actorRole: actor.role, ip: clientIp(req), metadata: { section: media.section, title: media.title } });
    return NextResponse.json({ success: true, media }, { status: 201 });
  } catch (err: any) { return NextResponse.json({ success: false, message: err.message }, { status: 500 }); }
}

export async function PATCH(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  try {
    const { id, ...body } = await req.json();
    if (!id) return NextResponse.json({ success: false, message: 'ID media wajib diisi.' }, { status: 400 });
    if (body.section && !isLandingSection(body.section)) return NextResponse.json({ success: false, message: 'Section media tidak valid.' }, { status: 400 });
    const media = await prisma.landingMedia.update({ where: { id }, data: { ...(body.section ? { section: body.section } : {}), ...(body.title !== undefined ? { title: String(body.title).trim().slice(0, 100) } : {}), ...(body.subtitle !== undefined ? { subtitle: String(body.subtitle ?? '').trim().slice(0, 180) || null } : {}), ...(body.imageUrl !== undefined ? { imageUrl: String(body.imageUrl).trim().slice(0, 500) } : {}), ...(body.altText !== undefined ? { altText: String(body.altText ?? '').trim().slice(0, 180) || null } : {}), ...(body.sortOrder !== undefined ? { sortOrder: Number(body.sortOrder) || 0 } : {}), ...(body.isActive !== undefined ? { isActive: Boolean(body.isActive) } : {}) } });
    return NextResponse.json({ success: true, media, message: 'Media diperbarui.' });
  } catch (err: any) { return NextResponse.json({ success: false, message: err.message }, { status: 400 }); }
}

export async function DELETE(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return NextResponse.json({ success: false, message: 'ID media wajib diisi.' }, { status: 400 });
  await prisma.landingMedia.delete({ where: { id } });
  return NextResponse.json({ success: true, message: 'Media dihapus.' });
}
