import { NextResponse } from 'next/server';
import { requireAdminAccess } from '@/lib/auth';
import { getAiUsageSummary } from '@/lib/ai-keys';

export const runtime = 'nodejs';

/** GET /api/v1/admin/ai/usage?days=7 */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const { searchParams } = new URL(req.url);
    const days = Number(searchParams.get('days') ?? 7);
    return NextResponse.json({
      success: true,
      summary: await getAiUsageSummary(Number.isFinite(days) ? days : 7),
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
