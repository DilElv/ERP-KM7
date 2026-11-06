import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { n8nAutomationService } from '@/modules/automation/n8n.service';
import { requireAdminAccess } from '@/lib/auth';
import { countPendingSheetSync } from '@/lib/repo/finance.repo';
import { getServiceSettings } from '@/lib/system-settings';

/**
 * GET /api/v1/automation/logs?limit=20
 * Riwayat sinkronisasi (n8n / Google Sheets) beserta status webhook.
 * Hanya admin — memuat host integrasi & payload ringkas (PRD v2 §2).
 */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const limit = Math.min(Number(searchParams.get('limit') || 20), 100);

  try {
    const [logs, total, failed, pending] = await Promise.all([
      prisma.integrationLog.findMany({ orderBy: { createdAt: 'desc' }, take: limit }),
      prisma.integrationLog.count(),
      prisma.integrationLog.count({ where: { ok: false } }),
      countPendingSheetSync(),
    ]);
    const settings = await getServiceSettings();

    return NextResponse.json({
      success: true,
      configured: {
        bookingPaid: n8nAutomationService.isConfigured('BOOKING_PAID'),
        externalRevenue: n8nAutomationService.isConfigured('EXTERNAL_REVENUE_RECORDED'),
        sheets: Boolean(process.env.N8N_WEBHOOK_SHEETS?.trim()),
      },
      enabled: settings,
      stats: { total, failed },
      pending,
      logs: logs.map((l) => ({
        id: l.id,
        event: l.event,
        targetHost: l.targetHost,
        ok: l.ok,
        httpStatus: l.httpStatus,
        attempts: l.attempts,
        durationMs: l.durationMs,
        message: l.message,
        createdAt: l.createdAt.toISOString(),
      })),
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
