import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { verifyPassword } from '@/lib/password';
import { recordAudit } from '@/lib/repo/audit.repo';

/**
 * POST /api/v1/admin/security/revoke-sessions
 * Body: { scope: 'self' | 'all', password, confirm? }
 * Menaikkan sessionVersion sehingga semua token lama ditolak.
 */
export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ success: false, message: 'Sesi tidak ditemukan.' }, { status: 401 });

  try {
    const body = await req.json();
    const scope = String(body?.scope ?? 'self').toLowerCase();
    const password = String(body?.password ?? '');
    if (scope === 'all' && String(body?.confirm ?? '') !== 'PUTUSKAN SEMUA') {
      return NextResponse.json(
        { success: false, message: 'Ketik "PUTUSKAN SEMUA" untuk memutus sesi seluruh pengguna.' },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json({ success: false, message: 'Password salah.' }, { status: 400 });
    }

    let affected = 1;
    if (scope === 'all') {
      const result = await prisma.user.updateMany({ data: { sessionVersion: { increment: 1 } } });
      affected = result.count;
    } else {
      await prisma.user.update({
        where: { id: userId },
        data: { sessionVersion: { increment: 1 } },
      });
    }

    const actor = await getActor(req);
    await recordAudit({
      action: 'ADMIN_SESSIONS_REVOKED',
      entity: 'user',
      entityId: scope === 'all' ? null : userId,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { scope, affected },
    });

    return NextResponse.json({
      success: true,
      affected,
      message:
        scope === 'all'
          ? 'Semua sesi pengguna diputus. Mereka harus login ulang.'
          : 'Sesi Anda di semua perangkat diputus. Silakan login ulang.',
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 400 });
  }
}
