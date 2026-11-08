import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { decryptSecret, encryptSecret } from '@/lib/ai-crypto';
import {
  buildOtpauthUrl,
  generateBackupCodes,
  generateTotpSecret,
  hashBackupCodes,
  verifyTotp,
} from '@/lib/totp';
import { verifyPassword } from '@/lib/password';
import { recordAudit } from '@/lib/repo/audit.repo';
import { auth } from '@/auth';

/** Status 2FA admin yang sedang login. */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ success: false, message: 'Sesi tidak ditemukan.' }, { status: 401 });

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { twoFactorEnabled: true, twoFactorBackupCodes: true },
  });
  if (!user) return NextResponse.json({ success: false, message: 'Akun tidak ditemukan.' }, { status: 404 });
  let remaining = 0;
  try {
    remaining = user.twoFactorBackupCodes ? (JSON.parse(user.twoFactorBackupCodes) as string[]).length : 0;
  } catch {
    remaining = 0;
  }
  return NextResponse.json({ success: true, enabled: user.twoFactorEnabled, backupCodesRemaining: remaining });
}

/**
 * POST /api/v1/admin/security/2fa
 * Body: { action: 'setup' | 'verify' | 'disable', code?, password? }
 */
export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ success: false, message: 'Sesi tidak ditemukan.' }, { status: 401 });

  try {
    const body = await req.json();
    const action = String(body?.action ?? '').toLowerCase();
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return NextResponse.json({ success: false, message: 'Akun tidak ditemukan.' }, { status: 404 });

    if (action === 'setup') {
      if (user.twoFactorEnabled) {
        return NextResponse.json({ success: false, message: '2FA sudah aktif. Nonaktifkan dulu untuk mengatur ulang.' }, { status: 409 });
      }
      const secret = generateTotpSecret();
      await prisma.user.update({
        where: { id: userId },
        data: { twoFactorSecret: encryptSecret(secret), twoFactorEnabled: false },
      });
      return NextResponse.json({
        success: true,
        secret,
        otpauthUrl: buildOtpauthUrl(secret, user.email ?? user.phone),
        message: 'Pindai QR/otpauth di aplikasi authenticator, lalu masukkan kode 6 digit untuk mengaktifkan.',
      });
    }

    if (action === 'verify') {
      const code = String(body?.code ?? '').trim();
      if (!user.twoFactorSecret) {
        return NextResponse.json({ success: false, message: 'Mulai setup 2FA terlebih dahulu.' }, { status: 400 });
      }
      let valid = false;
      try {
        valid = verifyTotp(decryptSecret(user.twoFactorSecret), code);
      } catch {
        valid = false;
      }
      if (!valid) {
        return NextResponse.json({ success: false, message: 'Kode 2FA tidak valid atau kedaluwarsa.' }, { status: 400 });
      }
      const backupCodes = generateBackupCodes(10);
      await prisma.user.update({
        where: { id: userId },
        data: {
          twoFactorEnabled: true,
          twoFactorBackupCodes: hashBackupCodes(backupCodes),
          sessionVersion: { increment: 1 },
        },
      });
      const actor = await getActor(req);
      await recordAudit({
        action: 'ADMIN_2FA_ENABLED',
        entity: 'user',
        entityId: userId,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        ip: clientIp(req),
      });
      return NextResponse.json({
        success: true,
        backupCodes,
        message: '2FA aktif. Simpan kode cadangan ini di tempat aman — hanya ditampilkan sekali.',
      });
    }

    if (action === 'disable') {
      const password = String(body?.password ?? '');
      if (!verifyPassword(password, user.passwordHash)) {
        return NextResponse.json({ success: false, message: 'Password salah.' }, { status: 400 });
      }
      await prisma.user.update({
        where: { id: userId },
        data: { twoFactorEnabled: false, twoFactorSecret: null, twoFactorBackupCodes: null },
      });
      const actor = await getActor(req);
      await recordAudit({
        action: 'ADMIN_2FA_DISABLED',
        entity: 'user',
        entityId: userId,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        ip: clientIp(req),
      });
      return NextResponse.json({ success: true, message: '2FA dinonaktifkan.' });
    }

    return NextResponse.json({ success: false, message: 'Aksi 2FA tidak valid.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
