import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { fileResponse } from '@/lib/export/response';
import { recordAudit } from '@/lib/repo/audit.repo';

export const runtime = 'nodejs';

const csvCell = (value: unknown) => {
  const text = value === null || value === undefined ? '' : String(value);
  return `"${text.replace(/"/g, '""')}"`;
};

/**
 * GET /api/v1/audit/export?format=csv&limit=1000&action=&start=&end=
 * Ekspor jejak audit untuk kepatuhan/arsip.
 */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const format = (searchParams.get('format') ?? 'csv').toLowerCase();
  const limit = Math.min(Math.max(Number(searchParams.get('limit') ?? 2000), 1), 10_000);
  const action = searchParams.get('action') ?? undefined;
  const start = searchParams.get('start') ?? undefined;
  const end = searchParams.get('end') ?? undefined;

  try {
    const rows = await prisma.auditLog.findMany({
      where: {
        ...(action ? { action } : {}),
        ...(start || end
          ? {
              createdAt: {
                ...(start ? { gte: new Date(`${start}T00:00:00.000Z`) } : {}),
                ...(end ? { lte: new Date(`${end}T23:59:59.999Z`) } : {}),
              },
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    const actor = await getActor(req);
    await recordAudit({
      action: 'AUDIT_EXPORT',
      entity: 'audit_log',
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { format, rows: rows.length, action, start, end },
    });

    if (format === 'json') {
      return NextResponse.json({ success: true, rows });
    }

    const header = ['Waktu', 'Aksi', 'Entitas', 'ID Entitas', 'Pelaku', 'Role', 'IP', 'Metadata'];
    const lines = rows.map((row) =>
      [
        row.createdAt.toISOString(),
        row.action,
        row.entity,
        row.entityId ?? '',
        row.actorName ?? '',
        row.actorRole ?? '',
        row.ip ?? '',
        row.metadata ? JSON.stringify(row.metadata) : '',
      ]
        .map(csvCell)
        .join(',')
    );
    const csv = `\uFEFF${[header.map(csvCell).join(','), ...lines].join('\r\n')}`;
    return fileResponse(
      Buffer.from(csv, 'utf8'),
      'text/csv; charset=utf-8',
      `audit-log-km7-${new Date().toISOString().slice(0, 10)}.csv`
    );
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
