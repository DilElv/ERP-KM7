import { NextResponse } from 'next/server';
import { auth } from '@/auth';

/** Waktu server resmi untuk watermark dan validasi absensi (Asia/Jakarta). */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ success: false, message: 'Belum login.' }, { status: 401 });
  const now = new Date();
  return NextResponse.json({ success: true, serverTime: now.toISOString() });
}
