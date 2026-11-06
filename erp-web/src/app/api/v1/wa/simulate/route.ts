import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { requireAdminAccess } from '@/lib/auth';
import { processWhatsAppMessage } from '@/modules/wa-agent/agent';

/**
 * POST /api/v1/wa/simulate
 * Menjalankan agent WA dan tool database asli dari dashboard admin, TANPA
 * mengirim balasan keluar ke WhatsApp. Ini pengganti UI simulator statis.
 */
export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const { messageText, history } = await req.json();
    const text = String(messageText ?? '').trim();
    if (!text) {
      return NextResponse.json({ success: false, message: 'Pesan tidak boleh kosong.' }, { status: 400 });
    }

    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, message: 'Simulator WA membutuhkan sesi login admin.' },
        { status: 401 }
      );
    }
    const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { phone: true } });
    if (!user) return NextResponse.json({ success: false, message: 'Akun admin tidak ditemukan.' }, { status: 404 });

    const chatHistory = Array.isArray(history)
      ? history
          .filter(
            (m: unknown): m is { role: 'user' | 'assistant'; content: string } =>
              Boolean(m) &&
              typeof m === 'object' &&
              ((m as { role?: unknown }).role === 'user' ||
                (m as { role?: unknown }).role === 'assistant') &&
              typeof (m as { content?: unknown }).content === 'string'
          )
          .slice(-12)
      : [];

    const result = await processWhatsAppMessage({
      fromPhone: user.phone,
      messageText: text,
      history: chatHistory,
    });
    return NextResponse.json({ success: true, reply: result.replyText, tools: result.toolCallsExecuted });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
