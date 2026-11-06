import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { recordAudit } from '@/lib/repo/audit.repo';
import {
  getServiceSettings,
  SETTING_SHEETS_SYNC_ENABLED,
  SETTING_WA_BOT_ENABLED,
  setServiceSetting,
} from '@/lib/system-settings';

export const runtime = 'nodejs';

/**
 * Sakelar layanan yang hanya dapat diubah Admin setelah login:
 *   - waBotEnabled      → auto-reply WhatsApp
 *   - sheetsSyncEnabled → sinkronisasi n8n / Google Sheets
 *
 * Bot dan sinkronisasi default MATI sampai Admin mengaktifkannya.
 */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const settings = await getServiceSettings();
    return NextResponse.json({
      success: true,
      settings,
      configured: {
        sheetsWebhook: Boolean(process.env.N8N_WEBHOOK_SHEETS?.trim()),
        baileysGateway: Boolean(process.env.WA_BAILEYS_URL?.trim()),
      },
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  let body: { waBotEnabled?: unknown; sheetsSyncEnabled?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, message: 'Body JSON tidak valid.' }, { status: 400 });
  }

  const updates: Array<{ key: string; enabled: boolean }> = [];
  if (typeof body.waBotEnabled === 'boolean') {
    updates.push({ key: SETTING_WA_BOT_ENABLED, enabled: body.waBotEnabled });
  }
  if (typeof body.sheetsSyncEnabled === 'boolean') {
    updates.push({ key: SETTING_SHEETS_SYNC_ENABLED, enabled: body.sheetsSyncEnabled });
  }

  if (updates.length === 0) {
    return NextResponse.json(
      { success: false, message: 'Tidak ada pengaturan yang dikirim.' },
      { status: 400 }
    );
  }

  try {
    for (const update of updates) {
      await setServiceSetting(update.key, update.enabled);
    }

    const actor = await getActor(req);
    await recordAudit({
      action: 'SERVICE_TOGGLE',
      entity: 'system_setting',
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: Object.fromEntries(updates.map((u) => [u.key, u.enabled])),
    });

    return NextResponse.json({
      success: true,
      settings: await getServiceSettings(),
      message: 'Pengaturan layanan diperbarui.',
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
