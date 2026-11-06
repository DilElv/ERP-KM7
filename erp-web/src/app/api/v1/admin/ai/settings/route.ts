import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { recordAudit } from '@/lib/repo/audit.repo';
import {
  DEFAULT_AI_DAILY_LIMIT_PER_PHONE,
  DEFAULT_AI_FALLBACK_MODEL,
  DEFAULT_AI_PRIMARY_MODEL,
  SETTING_AI_DAILY_LIMIT_PER_PHONE,
  SETTING_AI_ENABLED,
  SETTING_AI_FALLBACK_MODEL,
  SETTING_AI_PRIMARY_MODEL,
  getAiSettings,
  setAiSetting,
} from '@/lib/system-settings';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    return NextResponse.json({
      success: true,
      settings: await getAiSettings(),
      defaults: {
        dailyLimitPerPhone: DEFAULT_AI_DAILY_LIMIT_PER_PHONE,
        primaryModel: DEFAULT_AI_PRIMARY_MODEL,
        fallbackModel: DEFAULT_AI_FALLBACK_MODEL,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

/** PATCH /api/v1/admin/ai/settings */
export async function PATCH(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  let body: {
    enabled?: unknown;
    dailyLimitPerPhone?: unknown;
    primaryModel?: unknown;
    fallbackModel?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, message: 'Body JSON tidak valid.' }, { status: 400 });
  }

  const updates: Array<{ key: string; value: string | number | boolean }> = [];

  if (typeof body.enabled === 'boolean') {
    updates.push({ key: SETTING_AI_ENABLED, value: body.enabled });
  }

  if (body.dailyLimitPerPhone !== undefined) {
    const limit = Number(body.dailyLimitPerPhone);
    if (!Number.isFinite(limit) || limit < 1 || limit > 500) {
      return NextResponse.json(
        { success: false, message: 'Batas AI per pelanggan harus 1–500 per hari.' },
        { status: 400 }
      );
    }
    updates.push({ key: SETTING_AI_DAILY_LIMIT_PER_PHONE, value: Math.trunc(limit) });
  }

  if (body.primaryModel !== undefined) {
    const model = String(body.primaryModel).trim();
    if (!model) {
      return NextResponse.json({ success: false, message: 'Model utama tidak boleh kosong.' }, { status: 400 });
    }
    updates.push({ key: SETTING_AI_PRIMARY_MODEL, value: model });
  }

  if (body.fallbackModel !== undefined) {
    const model = String(body.fallbackModel).trim();
    if (!model) {
      return NextResponse.json({ success: false, message: 'Model cadangan tidak boleh kosong.' }, { status: 400 });
    }
    updates.push({ key: SETTING_AI_FALLBACK_MODEL, value: model });
  }

  if (updates.length === 0) {
    return NextResponse.json({ success: false, message: 'Tidak ada pengaturan yang dikirim.' }, { status: 400 });
  }

  try {
    for (const update of updates) {
      await setAiSetting(update.key, update.value);
    }

    const actor = await getActor(req);
    await recordAudit({
      action: 'AI_SETTINGS_UPDATE',
      entity: 'system_setting',
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: Object.fromEntries(updates.map((u) => [u.key, u.value])),
    });

    return NextResponse.json({
      success: true,
      settings: await getAiSettings(),
      message: 'Pengaturan AI diperbarui.',
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
