import { NextResponse } from 'next/server';
import { currentWaProvider } from '@/modules/wa/wa-sender';
import { isWaBotEnabled } from '@/lib/system-settings';

/**
 * GET /api/v1/wa/status
 * Status pengirim WhatsApp yang sedang aktif (console / baileys / cloud-api).
 * Untuk provider `baileys`, status diambil dari gateway lokal.
 */
export async function GET() {
  const provider = currentWaProvider();
  const botEnabled = await isWaBotEnabled();

  if (provider === 'console') {
    return NextResponse.json({
      success: true,
      provider,
      botEnabled,
      connected: null,
      message: 'Mode dev: OTP hanya dicatat di konsol server.',
    });
  }

  if (provider === 'cloud-api') {
    const configured = Boolean(process.env.WA_PHONE_NUMBER_ID && process.env.WA_ACCESS_TOKEN);
    return NextResponse.json({
      success: true,
      provider,
      botEnabled,
      connected: configured ? true : null,
      message: configured
        ? 'Cloud API terkonfigurasi (mode resmi Meta).'
        : 'Cloud API belum dikonfigurasi: isi WA_PHONE_NUMBER_ID & WA_ACCESS_TOKEN.',
    });
  }

  const url = process.env.WA_BAILEYS_URL;
  if (!url) {
    return NextResponse.json({
      success: true,
      provider,
      botEnabled,
      connected: false,
      message: 'WA_BAILEYS_URL belum diisi di .env.',
    });
  }

  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/status`, { cache: 'no-store' });
    const data = await res.json();
    return NextResponse.json({
      success: true,
      provider,
      botEnabled,
      connected: Boolean(data.connected),
      me: data.me ?? null,
      connectedAt: data.connectedAt ?? null,
      hasQr: Boolean(data.hasQr),
      message: data.connected
        ? 'Gateway Baileys terhubung.'
        : data.hasQr
          ? 'Gateway jalan — menunggu scan QR.'
          : 'Gateway jalan — belum terhubung.',
    });
  } catch (err: any) {
    return NextResponse.json({
      success: true,
      provider,
      botEnabled,
      connected: false,
      message: `Gateway tidak bisa dihubungi. Jalankan: npm run wa:gateway (${err.message})`,
    });
  }
}
