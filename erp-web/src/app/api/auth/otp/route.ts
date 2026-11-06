import { NextResponse } from 'next/server';
import { requestOtp } from '@/lib/otp';
import { checkRateLimit, requestIp } from '@/lib/rate-limit';

/**
 * POST /api/auth/otp
 * Minta kode OTP WhatsApp untuk login.
 * Body: { phone: string }
 *
 * Di mode dev (WA_PROVIDER=console), respons menyertakan `devCode` supaya bisa
 * langsung dites tanpa WhatsApp asli.
 */
export async function POST(req: Request) {
  const ipLimit = await checkRateLimit(`otp:ip:${requestIp(req)}`, 10, 60 * 60 * 1000);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { success: false, message: `Terlalu banyak permintaan OTP. Coba lagi dalam ${ipLimit.retryAfterSeconds} detik.` },
      { status: 429, headers: { 'Retry-After': String(ipLimit.retryAfterSeconds) } }
    );
  }
  let phone = '';
  try {
    ({ phone } = await req.json());
  } catch {
    return NextResponse.json(
      { success: false, message: 'Body JSON tidak valid.' },
      { status: 400 }
    );
  }

  if (!phone) {
    return NextResponse.json(
      { success: false, message: 'Nomor WhatsApp wajib diisi.' },
      { status: 400 }
    );
  }

  const result = await requestOtp(String(phone));
  return NextResponse.json(
    { success: result.ok, message: result.message, devCode: result.devCode },
    { status: result.ok ? 200 : 429 }
  );
}
