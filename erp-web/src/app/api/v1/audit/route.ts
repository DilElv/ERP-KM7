import { NextResponse } from 'next/server';
import { requireAdminAccess } from '@/lib/auth';
import { listAudit } from '@/lib/repo/audit.repo';

/**
 * GET /api/v1/audit?limit=50&action=EXPENSE_CREATE
 * Jejak aksi admin (audit log) — admin only, PRD v2 §2.
 */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const limit = Number(searchParams.get('limit') ?? 50);
  const action = searchParams.get('action') ?? undefined;

  try {
    const rows = await listAudit({ limit: Number.isFinite(limit) ? limit : 50, action });
    return NextResponse.json({ success: true, rows });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
