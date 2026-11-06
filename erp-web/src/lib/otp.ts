/**
 * Layanan OTP WhatsApp (login tanpa password).
 *
 * Alur:
 *   1. `requestOtp(phone)`  → buat kode 6 digit, simpan HASH-nya, kirim via WA.
 *   2. `verifyOtp(phone, code)` → cocokkan hash, tandai terpakai.
 *
 * Keamanan dasar yang sudah diterapkan:
 *   - kode disimpan sebagai HMAC-SHA256 (bukan plaintext),
 *   - masa berlaku 5 menit,
 *   - maksimum 5 percobaan per kode,
 *   - jeda kirim ulang 60 detik + batas 5 kiriman per jam per nomor.
 */

import crypto from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { sendWhatsAppMessage } from '@/modules/wa/wa-sender';
import { normalizePhone } from '@/lib/phone';

export const OTP_TTL_MINUTES = 5;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_SECONDS = 60;
const MAX_PER_HOUR = 5;

// Implementasi ada di `@/lib/phone` (murni, aman untuk browser). Diekspor ulang
// di sini supaya pemanggil lama (`auth.ts`) tidak perlu diubah.
export { normalizePhone };

function otpSecret(): string {
  return process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || 'km7-dev-secret';
}

function hashCode(phone: string, code: string): string {
  return crypto.createHmac('sha256', otpSecret()).update(`${phone}:${code}`).digest('hex');
}

function generateCode(): string {
  return String(crypto.randomInt(100_000, 1_000_000));
}

export interface RequestOtpResult {
  ok: boolean;
  message: string;
  /** Hanya diisi saat mode dev (WA_PROVIDER=console) agar mudah dites. */
  devCode?: string;
}

export async function requestOtp(rawPhone: string): Promise<RequestOtpResult> {
  const phone = normalizePhone(rawPhone);
  if (phone.length < 10 || phone.length > 15) {
    return { ok: false, message: 'Nomor WhatsApp tidak valid.' };
  }

  const now = Date.now();

  // Jeda kirim ulang
  const latest = await prisma.otpCode.findFirst({
    where: { phone },
    orderBy: { createdAt: 'desc' },
  });
  if (latest) {
    const since = now - latest.createdAt.getTime();
    if (since < RESEND_COOLDOWN_SECONDS * 1000) {
      const wait = Math.ceil((RESEND_COOLDOWN_SECONDS * 1000 - since) / 1000);
      return { ok: false, message: `Mohon tunggu ${wait} detik sebelum minta kode lagi.` };
    }
  }

  // Batas per jam
  const lastHour = await prisma.otpCode.count({
    where: { phone, createdAt: { gte: new Date(now - 60 * 60 * 1000) } },
  });
  if (lastHour >= MAX_PER_HOUR) {
    return { ok: false, message: 'Terlalu banyak permintaan OTP. Coba lagi nanti.' };
  }

  const code = generateCode();
  await prisma.otpCode.create({
    data: {
      phone,
      codeHash: hashCode(phone, code),
      expiresAt: new Date(now + OTP_TTL_MINUTES * 60 * 1000),
    },
  });

  const send = await sendWhatsAppMessage(
    phone,
    `Kode OTP KM7 Arena Anda: *${code}*\nBerlaku ${OTP_TTL_MINUTES} menit. Jangan bagikan kode ini kepada siapa pun.`
  );

  const isDev = (process.env.WA_PROVIDER || 'console').toLowerCase().trim() === 'console';
  if (!send.ok) {
    return { ok: false, message: `Gagal mengirim OTP: ${send.detail ?? 'pengiriman WhatsApp gagal.'}` };
  }

  return {
    ok: true,
    message: `Kode OTP telah dikirim ke WhatsApp ${phone}.`,
    ...(isDev ? { devCode: code } : {}),
  };
}

export interface VerifyOtpResult {
  ok: boolean;
  message: string;
}

export async function verifyOtp(rawPhone: string, code: string): Promise<VerifyOtpResult> {
  const phone = normalizePhone(rawPhone);
  const otp = await prisma.otpCode.findFirst({
    where: { phone, consumedAt: null },
    orderBy: { createdAt: 'desc' },
  });

  if (!otp) return { ok: false, message: 'Belum ada kode OTP untuk nomor ini. Minta kode baru.' };
  if (otp.expiresAt.getTime() < Date.now()) return { ok: false, message: 'Kode OTP sudah kedaluwarsa.' };
  if (otp.attempts >= MAX_ATTEMPTS) {
    return { ok: false, message: 'Percobaan terlalu banyak. Minta kode OTP baru.' };
  }

  if (otp.codeHash !== hashCode(phone, String(code).trim())) {
    await prisma.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    return { ok: false, message: 'Kode OTP salah.' };
  }

  await prisma.otpCode.update({ where: { id: otp.id }, data: { consumedAt: new Date() } });
  return { ok: true, message: 'Kode OTP terverifikasi.' };
}
