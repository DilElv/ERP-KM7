import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { isCronRequest } from '@/lib/cron-auth';
import { releaseExpiredHolds } from '@/lib/repo/booking.repo';

export const dynamic = 'force-dynamic';

/**
 * POST/GET /api/v1/cron/maintenance
 * Pembersihan berkala: hold kedaluwarsa, OTP lama, log integrasi & audit lama.
 * Retensi dapat diatur lewat env AUDIT_RETENTION_DAYS (default 365) dan
 * INTEGRATION_LOG_RETENTION_DAYS (default 90).
 */
async function run(req: Request) {
  if (!isCronRequest(req)) {
    return NextResponse.json({ success: false, message: 'Cron secret tidak valid.' }, { status: 401 });
  }

  const auditDays = Math.max(Number(process.env.AUDIT_RETENTION_DAYS ?? 365), 30);
  const integrationDays = Math.max(Number(process.env.INTEGRATION_LOG_RETENTION_DAYS ?? 90), 7);
  const now = Date.now();
  const auditBefore = new Date(now - auditDays * 86_400_000);
  const integrationBefore = new Date(now - integrationDays * 86_400_000);
  const otpBefore = new Date(now - 2 * 86_400_000);

  try {
    const released = await releaseExpiredHolds();
    const [audit, integration, otp, waMessages] = await Promise.all([
      prisma.auditLog.deleteMany({ where: { createdAt: { lt: auditBefore } } }),
      prisma.integrationLog.deleteMany({ where: { createdAt: { lt: integrationBefore } } }),
      prisma.otpCode.deleteMany({ where: { expiresAt: { lt: otpBefore } } }),
      prisma.whatsAppMessage.deleteMany({ where: { createdAt: { lt: integrationBefore } } }),
    ]);

    return NextResponse.json({
      success: true,
      releasedExpiredHolds: released,
      retention: { auditDays, integrationDays },
      deleted: {
        auditLogs: audit.count,
        integrationLogs: integration.count,
        otpCodes: otp.count,
        waMessages: waMessages.count,
      },
      ranAt: new Date().toISOString(),
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

export async function GET(req: Request) {
  return run(req);
}

export async function POST(req: Request) {
  return run(req);
}
