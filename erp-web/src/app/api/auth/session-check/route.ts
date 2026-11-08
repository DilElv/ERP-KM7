import { NextResponse } from 'next/server';
import { auth } from '@/auth';

/**
 * GET /api/auth/session-check
 * Dipakai dashboard untuk mendeteksi sesi yang sudah diputus (kick-all-devices).
 */
export async function GET() {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  return NextResponse.json({
    success: true,
    valid: Boolean(session?.user?.id) && role !== 'USER',
    role: role ?? null,
  });
}
