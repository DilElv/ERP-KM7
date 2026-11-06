import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { processWhatsAppMessage } from '@/modules/wa-agent/agent';
import { sendWhatsAppMessage } from '@/modules/wa/wa-sender';
import { isWaBotEnabled } from '@/lib/system-settings';

/**
 * Webhook WhatsApp Cloud API (Meta).
 *
 * GET  → verifikasi `hub.challenge` memakai `WA_VERIFY_TOKEN`.
 * POST → terima pesan, jalankan agen, lalu kirim balasan lewat `wa-sender`.
 *
 * Keamanan: bila `WA_APP_SECRET` diset, header `x-hub-signature-256` wajib
 * cocok (HMAC-SHA256 body mentah). Payload "testing langsung" hanya diterima
 * di luar produksi.
 */

function verifyMetaSignature(rawBody: string, signature: string | null): boolean {
  const secret = process.env.WA_APP_SECRET;
  // Production wajib memiliki App Secret. Tanpa itu, siapa pun dapat mengirim
  // payload seolah-olah berasal dari Meta.
  if (!secret) return process.env.NODE_ENV !== 'production';
  if (!signature || !signature.startsWith('sha256=')) return false;

  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const provided = signature.slice('sha256='.length);
  if (provided.length !== expected.length) return false;

  return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');

  const VERIFY_TOKEN = process.env.WA_VERIFY_TOKEN;

  if (!VERIFY_TOKEN && process.env.NODE_ENV === 'production') {
    return new Response('Webhook belum dikonfigurasi.', { status: 503 });
  }

  if (VERIFY_TOKEN && mode === 'subscribe' && token === VERIFY_TOKEN) {
    return new Response(challenge, { status: 200 });
  }
  return new Response('Forbidden', { status: 403 });
}

export async function POST(req: Request) {
  try {
    // Body mentah dibutuhkan untuk verifikasi tanda tangan Meta.
    const rawBody = await req.text();
    if (!verifyMetaSignature(rawBody, req.headers.get('x-hub-signature-256'))) {
      return NextResponse.json({ success: false, message: 'Signature tidak valid.' }, { status: 401 });
    }

    let body: any;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ success: false, message: 'Body JSON tidak valid.' }, { status: 400 });
    }

    const message = body.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
    let fromPhone: string | undefined = message?.from;
    let messageText: string | undefined = message?.text?.body;

    // Fallback testing payload langsung — hanya di luar produksi.
    const isMetaPayload = Array.isArray(body.entry);
    if (!isMetaPayload && (body.from || body.fromPhone)) {
      if (process.env.NODE_ENV === 'production') {
        return NextResponse.json(
          { success: false, message: 'Payload tidak dikenali.' },
          { status: 400 }
        );
      }
      fromPhone = body.from || body.fromPhone;
      messageText = body.text || body.messageText;
    }

    if (!fromPhone || !messageText) {
      return NextResponse.json({ status: 'no_message_found' });
    }

    // Samakan perilaku Cloud API dengan gateway Baileys: koneksi boleh hidup,
    // tetapi auto-reply hanya bekerja setelah Admin menyalakannya.
    if (!(await isWaBotEnabled())) {
      return NextResponse.json({ success: true, disabled: true });
    }

    // Jalankan LLM Agent dengan tool-calling & parsing parkir offline.
    const agentResult = await processWhatsAppMessage({
      fromPhone,
      messageText,
    });

    // Kirim balasan kembali ke pelanggan (console/baileys/cloud-api).
    const sent = await sendWhatsAppMessage(fromPhone, agentResult.replyText);

    return NextResponse.json({
      success: true,
      sender: fromPhone,
      reply: agentResult.replyText,
      tools: agentResult.toolCallsExecuted,
      sent: sent.ok,
      sendDetail: sent.detail,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
