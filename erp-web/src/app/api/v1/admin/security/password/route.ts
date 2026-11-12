import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { hashPassword, verifyPassword } from '@/lib/password';
import { prisma } from '@/lib/prisma';
import { checkRateLimit, requestIp } from '@/lib/rate-limit';
import { recordAudit } from '@/lib/repo/audit.repo';

export const runtime = 'nodejs';

/**
 * POST /api/v1/admin/security/password
 * Ganti password akun admin yang sedang login.
 *
 * Body: { currentPassword, newPassword, confirmPassword }
 *
 * Setelah berhasil, `sessionVersion` dinaikkan agar sesi lama ditolak.
 * UI harus mengarahkan pengguna login ulang dengan password baru.
 */
export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json(
      { success: false, message: 'Sesi admin tidak ditemukan. Silakan login ulang.' },
      { status: 401 }
    );
  }

  const limiter = await checkRateLimit(`admin-password:${userId}:${requestIp(req)}`, 5, 15 * 60 * 1000);
  if (!limiter.allowed) {
    return NextResponse.json(
      {
        success: false,
        message: `Terlalu banyak percobaan. Coba lagi dalam ${limiter.retryAfterSeconds} detik.`,
      },
      { status: 429, headers: { 'Retry-After': String(limiter.retryAfterSeconds) } }
    );
  }

  try {
    const body = await req.json().catch(() => null);
    const currentPassword = String(body?.currentPassword ?? '');
    const newPassword = String(body?.newPassword ?? '');
    const confirmPassword = String(body?.confirmPassword ?? '');

    if (!currentPassword || !newPassword || !confirmPassword) {
      return NextResponse.json(
        { success: false, message: 'Password lama, password baru, dan konfirmasi wajib diisi.' },
        { status: 400 }
      );
    }
    if (newPassword.length < 8) {
      return NextResponse.json(
        { success: false, message: 'Password baru minimal 8 karakter.' },
        { status: 400 }
      );
    }
    if (newPassword.length > 200) {
      return NextResponse.json(
        { success: false, message: 'Password baru maksimal 200 karakter.' },
        { status: 400 }
      );
    }
    if (newPassword !== confirmPassword) {
      return NextResponse.json(
        { success: false, message: 'Konfirmasi password baru tidak sama.' },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, passwordHash: true, role: true },
    });
    if (!user || user.role !== 'ADMIN') {
      return NextResponse.json({ success: false, message: 'Akun admin tidak ditemukan.' }, { status: 404 });
    }
    if (!verifyPassword(currentPassword, user.passwordHash)) {
      return NextResponse.json({ success: false, message: 'Password lama salah.' }, { status: 400 });
    }
    if (verifyPassword(newPassword, user.passwordHash)) {
      return NextResponse.json(
        { success: false, message: 'Password baru harus berbeda dari password lama.' },
        { status: 400 }
      );
    }

    await prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash: hashPassword(newPassword),
        sessionVersion: { increment: 1 },
      },
    });

    const actor = await getActor(req);
    await recordAudit({
      action: 'ADMIN_PASSWORD_CHANGED',
      entity: 'user',
      entityId: userId,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
    });

    return NextResponse.json({
      success: true,
      message: 'Password berhasil diubah. Semua sesi lama diputus; silakan login ulang.',
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || 'Gagal mengubah password.' },
      { status: 500 }
    );
  }
}
