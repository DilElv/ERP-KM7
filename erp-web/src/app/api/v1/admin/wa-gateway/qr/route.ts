import { requireAdminAccess } from '@/lib/auth';

export const runtime = 'nodejs';

/**
 * Proxy QR Baileys untuk dashboard admin. Gateway tetap bind 127.0.0.1,
 * sehingga QR tidak pernah tersedia langsung dari internet.
 */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const baseUrl = process.env.WA_BAILEYS_URL;
  if (!baseUrl) return new Response('Gateway Baileys belum dikonfigurasi.', { status: 503 });

  try {
    const upstream = await fetch(`${baseUrl.replace(/\/$/, '')}/qr.svg`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(12_000),
    });
    const body = await upstream.text();
    return new Response(body, {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('content-type') ?? 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store, no-cache, must-revalidate, private',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response('Gateway Baileys tidak dapat dihubungi.', { status: 503 });
  }
}

/**
 * Minta gateway membuat QR baru. Hanya Admin login yang dapat memicunya.
 */
export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const baseUrl = process.env.WA_BAILEYS_URL;
  const token = process.env.WA_BAILEYS_TOKEN;
  if (!baseUrl || !token) {
    return Response.json(
      { success: false, message: 'Gateway Baileys belum dikonfigurasi.' },
      { status: 503 }
    );
  }

  try {
    const upstream = await fetch(`${baseUrl.replace(/\/$/, '')}/restart`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    });
    const data = await upstream.json().catch(() => ({}));
    return Response.json(
      {
        success: upstream.ok,
        connected: Boolean(data.connected),
        hasQr: Boolean(data.hasQr),
        message: data.hasQr
          ? 'QR baru siap dipindai.'
          : data.connected
            ? 'WhatsApp sudah terhubung.'
            : 'QR belum tersedia. Coba lagi beberapa detik.',
      },
      { status: upstream.status }
    );
  } catch {
    return Response.json(
      { success: false, message: 'Gateway Baileys tidak dapat dihubungi.' },
      { status: 503 }
    );
  }
}
