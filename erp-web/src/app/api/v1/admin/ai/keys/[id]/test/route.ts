import { NextResponse } from 'next/server';
import { requireAdminAccess } from '@/lib/auth';
import { getAiKeyRaw, markAiKeyTestResult } from '@/lib/ai-keys';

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

    return NextResponse.json({
      success: true,
      message: `Key valid. Google mengembalikan ${total} model yang tersedia.`,
      models: total,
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
