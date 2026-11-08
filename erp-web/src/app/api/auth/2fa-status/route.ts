import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { normalizePhone } from '@/lib/otp';
import { checkRateLimit, requestIp } from '@/lib/rate-limit';

/**
 * POST /api/auth/2fa-status { identifier }
 * Memberi tahu halaman login apakah akun memerlukan kode 2FA.
 */
export async function POST(req: Request) {
  const limit = await checkRateLimit(`2fa-status:${requestIp(req)}`, 30, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json({ success: false, enabled: false }, { status: 429 });
  }
  try {
    const body = await req.json().catch(() => ({}));
    const identifier = String(body?.identifier ?? '').trim();
    if (!identifier) return NextResponse.json({ success: true, enabled: false });

    const isEmail = identifier.includes('@');
    const user = isEmail
      ? await prisma.user.findUnique({ where: { email: identifier.toLowerCase() }, select: { twoFactorEnabled: true, isActive: true } })
      : await prisma.user.findUnique({ where: { phone: normalizePhone(identifier) }, select: { twoFactorEnabled: true, isActive: true } });

    return NextResponse.json({ success: true, enabled: Boolean(user?.isActive && user?.twoFactorEnabled) });
  } catch {
    return NextResponse.json({ success: true, enabled: false });
  }
}
