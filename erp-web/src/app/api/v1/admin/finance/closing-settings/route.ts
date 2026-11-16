import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { recordAudit } from '@/lib/repo/audit.repo';
import { getCashCloseSettings, setSettingValue, SETTING_CASH_CLOSE_DAY, SETTING_CASH_CLOSE_HOUR, SETTING_CASH_CLOSE_MINUTE } from '@/lib/system-settings';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  return NextResponse.json({ success: true, settings: await getCashCloseSettings() });
}

export async function PATCH(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  let body: { day?: unknown; hour?: unknown; minute?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ success: false, message: 'Body JSON tidak valid.' }, { status: 400 }); }
  const day = Number(body.day);
  const hour = Number(body.hour);
  const minute = Number(body.minute);
  if (!Number.isInteger(day) || day < 1 || day > 28 || !Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isInteger(minute) || minute < 0 || minute > 59) {
    return NextResponse.json({ success: false, message: 'Tanggal harus 1–28, jam 0–23, dan menit 0–59.' }, { status: 400 });
  }
  await Promise.all([
    setSettingValue(SETTING_CASH_CLOSE_DAY, String(day)),
    setSettingValue(SETTING_CASH_CLOSE_HOUR, String(hour)),
    setSettingValue(SETTING_CASH_CLOSE_MINUTE, String(minute)),
  ]);
  const actor = await getActor(req);
  await recordAudit({ action: 'CASH_CLOSE_SCHEDULE_UPDATE', entity: 'system_setting', actorId: actor.id, actorName: actor.name, actorRole: actor.role, ip: clientIp(req), metadata: { day, hour, minute } });
  return NextResponse.json({ success: true, settings: { day, hour, minute }, message: 'Jadwal tutup buku otomatis diperbarui.' });
}
