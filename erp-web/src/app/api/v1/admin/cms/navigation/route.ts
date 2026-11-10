import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/repo/audit.repo';
import { isSafeCmsUrl } from '@/lib/cms/url';

export const runtime = 'nodejs';

const isSafeHref = (value: unknown) => {
  const href = String(value ?? '').trim();
  return isSafeCmsUrl(href);
};

export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  const items = await prisma.cmsNavigationItem.findMany({ orderBy: [{ location: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }] });
  return NextResponse.json({ success: true, items });
}

/** Simpan daftar header/footer secara atomik. Tidak menerima HTML atau JS. */
export async function PUT(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  try {
    const body = await req.json();
    const raw = Array.isArray(body.items) ? body.items : null;
    if (!raw || raw.length > 30) return NextResponse.json({ success: false, message: 'Daftar navigasi tidak valid.' }, { status: 400 });
    const items: Array<{ id?: string; location: string; label: string; href: string; sortOrder: number; isActive: boolean }> = raw.map((item: any, sortOrder: number) => ({
      id: typeof item.id === 'string' ? item.id : undefined,
      location: item.location === 'FOOTER' ? 'FOOTER' : 'HEADER',
      label: String(item.label ?? '').trim().slice(0, 60),
      href: String(item.href ?? '').trim().slice(0, 500),
      sortOrder,
      isActive: item.isActive !== false,
    }));
    if (items.some((item) => !item.label || !isSafeHref(item.href))) return NextResponse.json({ success: false, message: 'Label atau tautan navigasi tidak valid.' }, { status: 400 });
    const existing = await prisma.cmsNavigationItem.findMany({ select: { id: true } });
    const incomingIds = new Set(items.flatMap((item) => item.id ? [item.id] : []));
    await prisma.$transaction([
      ...existing.filter((item) => !incomingIds.has(item.id)).map((item) => prisma.cmsNavigationItem.delete({ where: { id: item.id } })),
      ...items.map((item) => item.id
        ? prisma.cmsNavigationItem.update({ where: { id: item.id }, data: { location: item.location, label: item.label, href: item.href, sortOrder: item.sortOrder, isActive: item.isActive } })
        : prisma.cmsNavigationItem.create({ data: { location: item.location, label: item.label, href: item.href, sortOrder: item.sortOrder, isActive: item.isActive } })),
    ]);
    const actor = await getActor(req);
    await recordAudit({ action: 'CMS_NAVIGATION_SAVE', entity: 'cms_navigation', actorId: actor.id, actorName: actor.name, actorRole: actor.role, ip: clientIp(req), metadata: { count: items.length } });
    return NextResponse.json({ success: true, message: 'Navigasi tersimpan.' });
  } catch (error: any) { return NextResponse.json({ success: false, message: error.message || 'Gagal menyimpan navigasi.' }, { status: 400 }); }
}
