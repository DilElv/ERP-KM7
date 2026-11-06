import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { recordAudit } from '@/lib/repo/audit.repo';
import { isEncryptionConfigured } from '@/lib/ai-crypto';
import { createAiKey, listAiKeys, MAX_AI_KEYS } from '@/lib/ai-keys';
import { getAiSettings } from '@/lib/system-settings';

export const runtime = 'nodejs';

/** GET /api/v1/admin/ai/keys — daftar key (hanya 4 karakter akhir). */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const [keys, settings] = await Promise.all([listAiKeys(), getAiSettings()]);
    return NextResponse.json({
      success: true,
      keys,
      settings,
      maxKeys: MAX_AI_KEYS,
      encryptionConfigured: isEncryptionConfigured(),
      envFallbackConfigured: Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()),
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

/** POST /api/v1/admin/ai/keys — tambah key baru (maks. 4). */
export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  let body: { label?: unknown; projectLabel?: unknown; apiKey?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, message: 'Body JSON tidak valid.' }, { status: 400 });
  }

  const apiKey = String(body.apiKey ?? '').trim();
  if (!apiKey) {
    return NextResponse.json({ success: false, message: 'API key wajib diisi.' }, { status: 400 });
  }

  try {
    const actor = await getActor(req);
    const key = await createAiKey({
      label: String(body.label ?? '').trim(),
      projectLabel: body.projectLabel ? String(body.projectLabel).trim() : null,
      apiKey,
      createdById: actor.id,
    });

    await recordAudit({
      action: 'AI_KEY_CREATE',
      entity: 'ai_provider_key',
      entityId: key.id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: {
        label: key.label,
        projectLabel: key.projectLabel,
        keyLast4: key.maskedKey.slice(-4),
      },
    });

    return NextResponse.json({
      success: true,
      key,
      message: 'API key tersimpan terenkripsi.',
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err.message || 'Gagal menyimpan API key.' },
      { status: 400 }
    );
  }
}
