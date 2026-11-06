/**
 * Adapter pengirim pesan WhatsApp.
 *
 * Satu pintu untuk mengirim pesan WA, dengan 3 mode (atur lewat `WA_PROVIDER`):
 *
 *  - `console`  (DEFAULT, dev)  → pesan hanya di-log ke konsol server.
 *                 Cocok untuk menguji OTP tanpa kredensial apa pun.
 *  - `baileys`  (GRATIS)        → kirim lewat gateway Baileys lokal.
 *                 Baileys = library WhatsApp Web tidak resmi (gratis, tanpa
 *                 Meta Cloud API). Butuh proses Node yang hidup terus +
 *                 scan QR sekali pakai nomor WA asli. Set `WA_BAILEYS_URL`.
 *  - `cloud-api`(RESMI, berbayar) → WhatsApp Business Cloud API (Meta).
 *                 Butuh `WA_PHONE_NUMBER_ID` + `WA_ACCESS_TOKEN`.
 *
 * Mengembalikan hasil terstruktur supaya pemanggil bisa memberi tahu pengguna
 * bila pengiriman gagal (tidak pernah throw ke pemanggil).
 */

export type WaProvider = 'console' | 'baileys' | 'cloud-api';

export interface WaSendResult {
  ok: boolean;
  provider: WaProvider;
  detail?: string;
}

export function currentWaProvider(): WaProvider {
  const raw = (process.env.WA_PROVIDER || 'console').toLowerCase().trim();
  if (raw === 'baileys' || raw === 'cloud-api') return raw;
  return 'console';
}

export async function sendWhatsAppMessage(to: string, message: string): Promise<WaSendResult> {
  const provider = currentWaProvider();

  if (provider === 'console') {
    console.log(
      `\n┌─── [WA:console] Pesan ke ${to} ─────────────────────────\n` +
        `${message}\n` +
        `└──────────────────────────────────────────────────────────\n`
    );
    return { ok: true, provider, detail: 'Di-log ke konsol (mode dev).' };
  }

  if (provider === 'baileys') {
    const url = process.env.WA_BAILEYS_URL;
    if (!url) {
      return {
        ok: false,
        provider,
        detail: 'WA_BAILEYS_URL belum diset. Jalankan gateway Baileys lalu isi URL-nya.',
      };
    }
    try {
      const res = await fetch(`${url.replace(/\/$/, '')}/send`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(process.env.WA_BAILEYS_TOKEN
            ? { Authorization: `Bearer ${process.env.WA_BAILEYS_TOKEN}` }
            : {}),
        },
        body: JSON.stringify({ to, message }),
      });
      if (!res.ok) {
        return { ok: false, provider, detail: `Gateway Baileys menolak (HTTP ${res.status}).` };
      }
      return { ok: true, provider };
    } catch (err: any) {
      return { ok: false, provider, detail: `Gagal menghubungi gateway Baileys: ${err.message}` };
    }
  }

  // cloud-api
  const phoneNumberId = process.env.WA_PHONE_NUMBER_ID;
  const token = process.env.WA_ACCESS_TOKEN;
  if (!phoneNumberId || !token) {
    return {
      ok: false,
      provider,
      detail: 'WA_PHONE_NUMBER_ID / WA_ACCESS_TOKEN belum diset.',
    };
  }
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to,
        type: 'text',
        text: { body: message },
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      return { ok: false, provider, detail: `Cloud API gagal (HTTP ${res.status}): ${body.slice(0, 200)}` };
    }
    return { ok: true, provider };
  } catch (err: any) {
    return { ok: false, provider, detail: `Gagal menghubungi Cloud API: ${err.message}` };
  }
}
