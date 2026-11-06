import { NextResponse } from 'next/server';
import { requireAdminAccess } from '@/lib/auth';
import { getAiKeyRaw, markAiKeyTestResult } from '@/lib/ai-keys';
import { getAiSettings } from '@/lib/system-settings';

export const runtime = 'nodejs';

/**
 * POST /api/v1/admin/ai/keys/:id/test
 * Memvalidasi key ke endpoint models Google tanpa memakai token generate.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { id } = await params;
  const key = await getAiKeyRaw(id);
  if (!key) {
    return NextResponse.json(
      { success: false, message: 'Key tidak ditemukan atau gagal didekripsi.' },
      { status: 404 }
    );
  }

  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
      method: 'GET',
      headers: { 'x-goog-api-key': key.apiKey },
      signal: AbortSignal.timeout(15_000),
    });

    if (!res.ok) {
      let message = `Google menolak key (HTTP ${res.status}).`;
      try {
        const data = (await res.json()) as { error?: { message?: string } };
        if (data?.error?.message) message = data.error.message;
      } catch {
        /* biarkan pesan default */
      }
      await markAiKeyTestResult(id, false, message);
      return NextResponse.json({ success: false, message }, { status: 400 });
    }

    const data = (await res.json()) as { models?: Array<{ name?: string }> };
    const total = data.models?.length ?? 0;
    await markAiKeyTestResult(id, true, null);

    // Validasi key tidak cukup: cek juga model utama benar-benar bisa menjawab.
    let modelNote = '';
    let modelOk: boolean | null = null;
    try {
      const settings = await getAiSettings();
      const modelRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${settings.primaryModel}:generateContent`,
        {
          method: 'POST',
          headers: { 'x-goog-api-key': key.apiKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: 'Balas dengan satu kata: OK' }] }],
            generationConfig: { maxOutputTokens: 16, temperature: 0 },
          }),
          signal: AbortSignal.timeout(20_000),
        }
      );
      if (modelRes.ok) {
        modelOk = true;
        modelNote = ` Model ${settings.primaryModel} merespons normal.`;
      } else {
        modelOk = false;
        let reason = `HTTP ${modelRes.status}`;
        try {
          const errData = (await modelRes.json()) as { error?: { message?: string } };
          if (errData?.error?.message) reason = errData.error.message;
        } catch {
          /* pakai status */
        }
        modelNote = ` Namun model ${settings.primaryModel} belum bisa dipakai: ${reason.slice(0, 160)}`;
      }
    } catch {
      modelOk = false;
      modelNote = ' Namun uji model tidak selesai (timeout).';
    }

    return NextResponse.json({
      success: true,
      message: `Key valid. Google mengembalikan ${total} model yang tersedia.${modelNote}`,
      models: total,
      modelOk,
    });
  } catch (err: any) {
    const message =
      err?.name === 'TimeoutError'
        ? 'Tes key timeout. Coba lagi.'
        : err?.message || 'Gagal menghubungi Google.';
    await markAiKeyTestResult(id, false, message);
    return NextResponse.json({ success: false, message }, { status: 502 });
  }
}
