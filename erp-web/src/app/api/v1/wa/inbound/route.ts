import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { sendWhatsAppMessage } from '@/modules/wa/wa-sender';
import { processWhatsAppMessage } from '@/modules/wa-agent/agent';
import { normalizePhone } from '@/modules/wa-agent/finance-auth';
import { isWaBotEnabled } from '@/lib/system-settings';

export const runtime = 'nodejs';

const HELP_FOOTER = '\n\nKalau butuh bantuan petugas, tinggal ketik *ADMIN* ya, Kak.';
const ADMIN_COMMAND = /^(admin|cs|customer\s*service|operator|petugas|manusia)$/i;
const BOT_COMMAND = /^(bot|mulai\s*bot|aktifkan\s*bot)$/i;

function hasValidGatewayToken(req: Request): boolean {
  const expected = process.env.WA_BAILEYS_TOKEN;
  if (!expected) return false;
  return req.headers.get('authorization') === `Bearer ${expected}`;
}

/** Health check privat; dipakai gateway untuk memanaskan route saat konek. */
export async function GET(req: Request) {
  if (!hasValidGatewayToken(req)) {
    return NextResponse.json({ success: false, message: 'Token gateway tidak valid.' }, { status: 401 });
  }
  return NextResponse.json({ success: true, service: 'km7-wa-inbound', ready: true });
}

/** Simpan balasan bot ke riwayat (kegagalan simpan tidak menggagalkan balasan). */
async function saveAssistantMessage(phone: string, text: string) {
  try {
    await prisma.whatsAppMessage.create({
      data: { phone, role: 'assistant', content: text.slice(0, 4_000) },
    });
  } catch (err) {
    console.error('[WA inbound] gagal menyimpan riwayat balasan:', err);
  }
}

async function notifyAdmins(fromPhone: string, messageText: string) {
  const configuredEscalationPhone = normalizePhone(process.env.WA_ESCALATION_ADMIN_PHONE || '');
  const admins = configuredEscalationPhone
    ? [{ phone: configuredEscalationPhone }]
    : await prisma.user.findMany({
        where: { role: 'ADMIN', isActive: true },
        select: { phone: true },
      });
  const customerChatTemplate = `Halo Kak, saya admin KM7 Minisoccer. Saya lanjut bantu terkait pesan Kakak ya.`;
  const customerChatUrl = `https://wa.me/${fromPhone}?text=${encodeURIComponent(customerChatTemplate)}`;
  const message =
    `⚠️ *Permintaan admin dari pelanggan*\n\n` +
    `Nomor pelanggan: +${fromPhone}\n` +
    `Pesan terakhir: ${messageText.slice(0, 500)}\n\n` +
    `Balas langsung ke pelanggan:\n${customerChatUrl}\n\n` +
    'Bot untuk nomor ini dihentikan sementara. Pelanggan akan menunggu balasan petugas.';

  // Notifikasi gagal tidak boleh membuat pelanggan kehilangan konfirmasi eskalasi.
  await Promise.allSettled(admins.map((admin) => sendWhatsAppMessage(admin.phone, message)));
}

/**
 * Endpoint privat untuk wa-gateway lokal. Gateway hanya meneruskan chat masuk
 * 1:1; endpoint ini menjalankan agent dan mengelola eskalasi ke admin.
 */
export async function POST(req: Request) {
  if (!hasValidGatewayToken(req)) {
    return NextResponse.json({ success: false, message: 'Token gateway tidak valid.' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const fromPhone = normalizePhone(String(body.fromPhone ?? ''));
    const messageText = String(body.messageText ?? '').trim();
    const unsupportedMedia = body.unsupportedMedia === true;
    if (!/^62\d{7,14}$/.test(fromPhone) || (!messageText && !unsupportedMedia)) {
      return NextResponse.json({ success: false, message: 'Nomor atau pesan tidak valid.' }, { status: 400 });
    }

    // Simpan riwayat agar bot memahami konteks percakapan berikutnya.
    const previousMessages = await prisma.whatsAppMessage.findMany({
      where: { phone: fromPhone },
      orderBy: { createdAt: 'desc' },
      take: 12,
      select: { role: true, content: true },
    });
    const history = previousMessages
      .slice()
      .reverse()
      .map((m) => ({
        role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
        content: m.content,
      }));

    await prisma.whatsAppMessage.create({
      data: {
        phone: fromPhone,
        role: 'user',
        content: (messageText || '[Media tanpa teks]').slice(0, 4_000),
      },
    });

    // Auto-reply hanya berjalan setelah Admin mengaktifkannya dari dashboard.
    // Gateway tetap boleh terhubung, tetapi pesan tidak dibalas saat sakelar mati.
    if (!(await isWaBotEnabled())) {
      const reply =
        'Halo, Kak. Asisten chat KM7 sedang tidak aktif sementara, tetapi pesan Kakak sudah kami terima. ' +
        'Silakan tunggu balasan petugas, atau ketik *ADMIN* untuk meminta bantuan langsung.';
      await saveAssistantMessage(fromPhone, reply);
      return NextResponse.json({
        success: true,
        disabled: true,
        reply,
        message: 'Bot auto-reply sedang dinonaktifkan Admin.',
      });
    }

    const conversation = await prisma.whatsAppConversation.upsert({
      where: { phone: fromPhone },
      create: { phone: fromPhone, lastInboundAt: new Date() },
      update: { lastInboundAt: new Date() },
    });

    if (ADMIN_COMMAND.test(messageText)) {
      await prisma.whatsAppConversation.update({
        where: { phone: fromPhone },
        data: { botPaused: true, pausedAt: new Date() },
      });
      await notifyAdmins(fromPhone, messageText);
      const reply =
        'Baik Kak, permintaan untuk chat dengan admin sudah kami teruskan. Petugas KM7 akan membalas secepatnya. Untuk memakai bot lagi, ketik *BOT*.';
      await saveAssistantMessage(fromPhone, reply);
      return NextResponse.json({
        success: true,
        reply,
        escalated: true,
      });
    }

    if (conversation.botPaused) {
      if (messageText && BOT_COMMAND.test(messageText)) {
        await prisma.whatsAppConversation.update({
          where: { phone: fromPhone },
          data: { botPaused: false, pausedAt: null },
        });
        const reply =
          'Bot KM7 sudah aktif kembali, Kak. Saya bisa bantu cek jadwal, tarif, booking, fasilitas, atau status booking. ⚽' +
          HELP_FOOTER;
        await saveAssistantMessage(fromPhone, reply);
        return NextResponse.json({
          success: true,
          reply,
          resumed: true,
        });
      }
      const reply =
        'Pesan Kakak sudah menunggu balasan petugas admin KM7. Untuk kembali memakai bot, ketik *BOT*.';
      await saveAssistantMessage(fromPhone, reply);
      return NextResponse.json({
        success: true,
        reply,
        paused: true,
      });
    }

    // Stiker, foto tanpa caption, atau voice note tidak bisa dibaca agent.
    // Tetap balas supaya pelanggan tahu harus mengirim pesan teks.
    if (unsupportedMedia) {
      const reply =
        'Maaf Kak, saya belum bisa membaca stiker, gambar tanpa caption, atau voice note. ' +
        'Kirim pesan dalam bentuk teks ya, misalnya: “Cek jadwal Lapangan A besok jam 19.” ⚽' +
        (previousMessages.length === 0 ? HELP_FOOTER : '');
      await saveAssistantMessage(fromPhone, reply);
      return NextResponse.json({ success: true, reply, unsupportedMedia: true });
    }

    const result = await processWhatsAppMessage({ fromPhone, messageText, history });
    const reply = `${result.replyText.trim()}${previousMessages.length === 0 ? HELP_FOOTER : ''}`;
    await saveAssistantMessage(fromPhone, reply);
    return NextResponse.json({
      success: true,
      reply,
      tools: result.toolCallsExecuted,
    });
  } catch (err: any) {
    console.error('[WA inbound] gagal memproses pesan:', err);
    return NextResponse.json({ success: false, message: 'Gagal memproses pesan masuk.' }, { status: 500 });
  }
}
