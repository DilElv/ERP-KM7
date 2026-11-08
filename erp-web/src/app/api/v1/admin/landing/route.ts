import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { getLandingCms } from '@/lib/landing-cms';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/repo/audit.repo';

const KEYS = new Set([
  'landing_logo_url',
  'landing_hero_image_url',
  'landing_hero_badge',
  'landing_hero_title',
  'landing_hero_description',
  'landing_page_background_url',
]);

export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  return NextResponse.json({ success: true, cms: await getLandingCms() });
}

export async function PATCH(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  try {
    const body = await req.json();
    const values = Object.entries(body ?? {}).filter(([key]) => KEYS.has(key));
    if (values.length === 0) {
      return NextResponse.json({ success: false, message: 'Tidak ada pengaturan landing yang valid.' }, { status: 400 });
    }
    await prisma.$transaction(values.map(([key, value]) =>
      prisma.systemSetting.upsert({
        where: { key },
        update: { value: String(value ?? '').trim().slice(0, 2_000) },
        create: { key, value: String(value ?? '').trim().slice(0, 2_000) },
      })
    ));
    const actor = await getActor(req);
    await recordAudit({ action: 'LANDING_SETTINGS_UPDATE', entity: 'landing', actorId: actor.id, actorName: actor.name, actorRole: actor.role, ip: clientIp(req), metadata: { keys: values.map(([key]) => key) } });
    return NextResponse.json({ success: true, cms: await getLandingCms(), message: 'Pengaturan landing disimpan.' });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
