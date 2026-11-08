import { NextResponse } from 'next/server';
import { statfsSync } from 'node:fs';
import { prisma } from '@/lib/prisma';
import { isCronRequest } from '@/lib/cron-auth';
import { isSheetsSyncEnabled } from '@/lib/system-settings';
import { countPendingSheetSync } from '@/lib/repo/finance.repo';
import { sendWhatsAppMessage } from '@/modules/wa/wa-sender';
import { setSettingValue } from '@/lib/system-settings';

export const dynamic = 'force-dynamic';

interface Check {
  name: string;
  ok: boolean;
  detail: string;
}

const ALERT_THROTTLE_MS = 30 * 60 * 1000;
const ALERT_KEY = 'last_health_alert_at';

function diskCheck(): Check {
  try {
    const stats = statfsSync(process.cwd());
    const total = stats.blocks * stats.bsize;
    const free = stats.bavail * stats.bsize;
    const usedPct = total > 0 ? ((total - free) / total) * 100 : 0;
    const freeGb = free / (1024 ** 3);
    const ok = usedPct < 90 && freeGb > 1;
    return {
      name: 'disk',
      ok,
      detail: `Terpakai ${usedPct.toFixed(1)}%, sisa ${freeGb.toFixed(1)} GB.`,
    };
  } catch (err: any) {
    return { name: 'disk', ok: false, detail: `Tidak dapat membaca disk: ${err.message}` };
  }
}

async function waCheck(): Promise<Check> {
  const provider = (process.env.WA_PROVIDER || 'console').toLowerCase();
  if (provider !== 'baileys') {
    return { name: 'wa_gateway', ok: true, detail: `Provider ${provider} (tidak butuh gateway lokal).` };
  }
  const url = process.env.WA_BAILEYS_URL?.trim();
  if (!url) return { name: 'wa_gateway', ok: false, detail: 'WA_BAILEYS_URL belum diisi.' };
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/status`, {
      signal: AbortSignal.timeout(5_000),
    });
    const body = await res.text();
    return {
      name: 'wa_gateway',
      ok: res.ok,
      detail: res.ok ? `Gateway merespons (HTTP ${res.status}).` : `Gateway HTTP ${res.status}: ${body.slice(0, 120)}`,
    };
  } catch (err: any) {
    return { name: 'wa_gateway', ok: false, detail: `Gagal menghubungi gateway: ${err.message}` };
  }
}

async function run(req: Request) {
  const authorized = isCronRequest(req);
  if (!authorized) {
    // Endpoint publik hanya mengembalikan status ringkas tanpa detail sensitif.
    const checks: Check[] = [
      { name: 'db', ok: await prisma.$queryRaw`SELECT 1`.then(() => true).catch(() => false), detail: 'Koneksi database.' },
      diskCheck(),
    ];
    return NextResponse.json(
      { success: checks.every((c) => c.ok), checks, time: new Date().toISOString() },
      { status: checks.every((c) => c.ok) ? 200 : 503 }
    );
  }

  const dbCheck: Check = await prisma
    .$queryRaw`SELECT 1`
    .then(() => ({ name: 'db', ok: true, detail: 'Koneksi database OK.' }))
    .catch((err: any) => ({ name: 'db', ok: false, detail: `Database gagal: ${err.message}` }));

  const [wa, pending] = await Promise.all([waCheck(), countPendingSheetSync()]);
  const sheetsEnabled = await isSheetsSyncEnabled();
  const sheetsCheck: Check = {
    name: 'sheets_sync',
    ok: !sheetsEnabled || Boolean(process.env.N8N_WEBHOOK_SHEETS?.trim()),
    detail: sheetsEnabled
      ? process.env.N8N_WEBHOOK_SHEETS?.trim()
        ? `AKTIF. Menunggu sinkron: ${pending.revenue} pendapatan + ${pending.expense} pengeluaran.`
        : 'AKTIF tetapi N8N_WEBHOOK_SHEETS kosong.'
      : 'NONAKTIF oleh admin.',
  };

  const checks = [dbCheck, wa, diskCheck(), sheetsCheck];
  const failed = checks.filter((c) => !c.ok);

  // Alert WhatsApp (maksimal sekali per 30 menit).
  let alerted = false;
  if (failed.length > 0 && process.env.NODE_ENV === 'production') {
    const last = await prisma.systemSetting.findUnique({ where: { key: ALERT_KEY } }).catch(() => null);
    const lastAt = last ? new Date(last.value).getTime() : 0;
    if (Date.now() - lastAt > ALERT_THROTTLE_MS) {
      const target =
        process.env.ALERT_WA_PHONE?.trim() ||
        (await prisma.user.findFirst({ where: { role: 'ADMIN', isActive: true }, select: { phone: true } }))?.phone;
      if (target) {
        const text = [
          '⚠️ Peringatan sistem KM7 ERP',
          ...failed.map((c) => `- ${c.name}: ${c.detail}`),
          `Waktu: ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB`,
        ].join('\n');
        const result = await sendWhatsAppMessage(target, text);
        alerted = result.ok;
        if (result.ok) await setSettingValue(ALERT_KEY, new Date().toISOString());
      }
    }
  }

  const ok = checks.every((c) => c.ok);
  return NextResponse.json(
    { success: ok, checks, pending, alerted, time: new Date().toISOString() },
    { status: ok ? 200 : 503 }
  );
}

export async function GET(req: Request) {
  return run(req);
}

export async function POST(req: Request) {
  return run(req);
}
