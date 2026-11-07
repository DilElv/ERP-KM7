/**
 * Gateway WhatsApp Baileys untuk KM7 Minisoccer ERP.
 * ------------------------------------------------------------------
 * Proses Node kecil yang menjaga koneksi WhatsApp Web (via Baileys) dan
 * membuka HTTP API sederhana untuk dipakai oleh aplikasi Next.js.
 *
 *   GET  /status  → status koneksi
 *   GET  /qr      → string QR (untuk dirender sendiri)
 *   POST /restart → buat sesi/QR baru (header: Authorization: Bearer <token>)
 *   POST /send    → { to, message }  (header: Authorization: Bearer <token>)
 *
 * Konfigurasi (opsional, lewat environment):
 *   GATEWAY_PORT      default 8787
 *   GATEWAY_TOKEN     default "km7-dev-gateway-token"  (WAJIB diganti di produksi)
 *   GATEWAY_AUTH_DIR  default ./auth_state  (berisi sesi login WhatsApp)
 *
 * PERINGATAN: Baileys adalah library TIDAK RESMI. Penggunaan berlebihan
 * berisiko membuat nomor WhatsApp diblokir Meta. Gunakan nomor cadangan.
 */

import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import { mkdir, rm } from 'node:fs/promises';
import pino from 'pino';
import qrcode from 'qrcode-terminal';
import QRCode from 'qrcode';
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  generateWAMessageFromContent,
  proto,
} from '@whiskeysockets/baileys';

const PORT = Number(process.env.GATEWAY_PORT || 8787);
const TOKEN = process.env.GATEWAY_TOKEN || 'km7-dev-gateway-token';
const AUTH_DIR = process.env.GATEWAY_AUTH_DIR || path.join(process.cwd(), 'auth_state');
// ERP hanya diakses melalui loopback. Token yang sama dipakai untuk mencegah
// aplikasi lain di jaringan lokal memaksa bot mengirim balasan.
const ERP_INBOUND_URL = process.env.WA_ERP_INBOUND_URL || 'http://127.0.0.1:3000/api/v1/wa/inbound';

const log = (msg) => console.log(`[wa-gateway] ${msg}`);

/** "@s.whatsapp.net" untuk 62xxxxxxxxxx */
function normalizeTo(raw) {
  let digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('0')) digits = '62' + digits.slice(1);
  if (!digits.startsWith('62') && digits.length <= 13) digits = '62' + digits;
  return digits ? `${digits}@s.whatsapp.net` : null;
}

let sock = null;
let connected = false;
let connectedAt = null;
let meJid = null;
let lastQr = null;
let lastError = null;
const recentlyHandledMessageIds = new Map();
let reconnectTimer = null;
let resettingSession = false;
let erpWarmAttempts = 0;
let erpWarmTimer = null;

/** Jadwalkan satu reconnect agar event close berulang tidak membuat banyak socket. */
function scheduleReconnect(delayMs = 3_000) {
  if (reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    startSock().catch((e) => log(`Gagal menyambung ulang: ${e.message}`));
  }, delayMs);
}

/**
 * Hapus kredensial logout/Bad MAC lalu siapkan folder sesi baru.
 * Hanya dipanggil saat Baileys menyatakan `DisconnectReason.loggedOut`, bukan
 * pada timeout biasa, sehingga QR tidak berubah tanpa alasan.
 */
async function resetLoggedOutSession() {
  if (resettingSession) return;
  resettingSession = true;
  try {
    lastQr = null;
    meJid = null;
    await rm(AUTH_DIR, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 });
    await mkdir(AUTH_DIR, { recursive: true });
    log('Sesi WhatsApp logout dihapus otomatis. Membuat QR baru...');
    scheduleReconnect(500);
  } catch (err) {
    lastError = `Reset sesi: ${err.message}`;
    log(`Gagal menghapus sesi logout: ${err.message}`);
    scheduleReconnect(3_000);
  } finally {
    resettingSession = false;
  }
}

function inboundText(message) {
  if (!message) return null;
  // Pesan pribadi dapat dibungkus WhatsApp sebagai ephemeral/view-once.
  if (message.ephemeralMessage?.message) return inboundText(message.ephemeralMessage.message);
  if (message.viewOnceMessage?.message) return inboundText(message.viewOnceMessage.message);
  if (message.viewOnceMessageV2?.message) return inboundText(message.viewOnceMessageV2.message);
  const legacyButton =
    message.buttonsResponseMessage?.selectedButtonId || message.templateButtonReplyMessage?.selectedId;
  if (legacyButton) return legacyButton;

  const nativeParams = message.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson;
  if (nativeParams) {
    try {
      const parsed = JSON.parse(nativeParams);
      if (parsed?.id) return String(parsed.id);
    } catch {
      /* bukan respons tombol yang dapat dibaca */
    }
  }

  return message.conversation || message.extendedTextMessage?.text || message.imageMessage?.caption || null;
}

/**
 * Kirim respons bot dengan quick-reply Admin. Bila WhatsApp klien tertentu
 * menolak interactive message, tetap kirim teks biasa agar pelanggan tidak
 * kehilangan jawaban dan masih bisa mengetik ADMIN secara manual.
 */
async function sendReplyWithAdminButton(activeSock, jid, text) {
  const safeText = String(text).slice(0, 4000);
  try {
    const interactive = proto.Message.fromObject({
      viewOnceMessage: {
        message: {
          messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 },
          interactiveMessage: {
            body: { text: safeText },
            footer: { text: 'Butuh petugas? Tekan Admin.' },
            nativeFlowMessage: {
              buttons: [
                {
                  name: 'quick_reply',
                  buttonParamsJson: JSON.stringify({ display_text: 'Admin', id: 'ADMIN' }),
                },
              ],
            },
          },
        },
      },
    });
    const outgoing = generateWAMessageFromContent(jid, interactive, { userJid: activeSock.user?.id });
    await activeSock.relayMessage(jid, outgoing.message, { messageId: outgoing.key.id });
  } catch (err) {
    log(`Tombol Admin tidak didukung klien (${err.message}); mengirim balasan teks biasa.`);
    await activeSock.sendMessage(jid, { text: `${safeText}\n\nKetik *ADMIN* untuk lanjut ke petugas.` });
  }
}

function isDuplicateInbound(id) {
  if (!id) return false;
  const now = Date.now();
  for (const [key, timestamp] of recentlyHandledMessageIds) {
    if (now - timestamp > 5 * 60_000) recentlyHandledMessageIds.delete(key);
  }
  if (recentlyHandledMessageIds.has(id)) return true;
  recentlyHandledMessageIds.set(id, now);
  return false;
}

async function handleInboundMessage(message, activeSock) {
  const key = message?.key;
  const remoteJid = key?.remoteJid || '';
  // WhatsApp versi terbaru dapat memakai LID (@lid) sebagai remoteJid.
  // Baileys v7 menyediakan remoteJidAlt yang berisi JID nomor telepon asli.
  const phoneJid = key?.remoteJidAlt?.endsWith('@s.whatsapp.net')
    ? key.remoteJidAlt
    : remoteJid.endsWith('@s.whatsapp.net')
      ? remoteJid
      : '';

  // Hanya chat pribadi dari pelanggan. Jangan proses pesan sendiri, grup,
  // status WhatsApp, dan broadcast agar tidak terjadi loop atau spam.
  if (!key) return;
  if (key.fromMe) {
    log(`Pesan sendiri diabaikan (id=${key.id ?? '-'}).`);
    return;
  }
  if (!phoneJid) {
    log(`Pesan masuk diabaikan: JID pelanggan tidak dapat dipetakan (jid=${remoteJid}, alt=${key.remoteJidAlt ?? '-'}).`);
    return;
  }
  if (isDuplicateInbound(key.id)) {
    log(`Pesan duplikat diabaikan (id=${key.id}).`);
    return;
  }

  const text = inboundText(message.message)?.trim() ?? '';
  const unsupportedMedia = !text;
  if (unsupportedMedia) {
    log(`Pesan masuk dari ${phoneJid} tanpa teks/caption; minta pelanggan mengetik.`);
  }
  const fromPhone = phoneJid.replace(/@s\.whatsapp\.net$/, '');
  log(`Pesan masuk diterima dari ${fromPhone}: ${text ? text.slice(0, 80) : '[media tanpa teks]'}`);

  try {
    const res = await fetch(ERP_INBOUND_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify({ fromPhone, messageText: text, messageId: key.id, unsupportedMedia }),
      // Next.js dev dapat perlu >45 dtk pada request pertama untuk compile
      // route agent. Jangan membatalkan pesan pelanggan sebelum ERP selesai.
      signal: AbortSignal.timeout(120_000),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.success || !body.reply) {
      log(`Pesan masuk dari ${fromPhone} tidak diproses ERP (HTTP ${res.status}).`);
      return;
    }
    // Balas ke JID percakapan asli. Untuk chat LID, Baileys v7 akan mengirim
    // lewat LID; nomor asli (`remoteJidAlt`) hanya dipakai untuk identitas ERP.
    await sendReplyWithAdminButton(activeSock, remoteJid, body.reply);
    log(`Auto-reply terkirim ke ${fromPhone}${body.escalated ? ' (eskalasi admin)' : ''}.`);
  } catch (err) {
    lastError = `Inbound ERP: ${err.message}`;
    log(`Gagal memproses pesan masuk dari ${fromPhone}: ${err.message}`);
  }
}

/** Memastikan route Next.js sudah ter-compile sebelum chat pelanggan masuk. */
async function warmErpInbound() {
  try {
    const res = await fetch(ERP_INBOUND_URL, {
      headers: { Authorization: `Bearer ${TOKEN}` },
      signal: AbortSignal.timeout(120_000),
    });
    if (res.ok) {
      erpWarmAttempts = 0;
      log('ERP inbound siap menerima auto-reply.');
    } else {
      lastError = `ERP warmup HTTP ${res.status}`;
      log(`ERP inbound belum siap (HTTP ${res.status}). Pastikan ERP port 3000 berjalan.`);
      scheduleErpWarmup();
    }
  } catch (err) {
    lastError = `ERP warmup: ${err.message}`;
    log(`ERP inbound belum dapat dihubungi: ${err.message}`);
    scheduleErpWarmup();
  }
}

/** ERP dapat lebih lambat hidup daripada gateway; coba ulang secara terbatas. */
function scheduleErpWarmup() {
  if (erpWarmTimer || erpWarmAttempts >= 6) return;
  erpWarmAttempts += 1;
  erpWarmTimer = setTimeout(() => {
    erpWarmTimer = null;
    void warmErpInbound();
  }, 10_000);
}

async function startSock() {
  await mkdir(AUTH_DIR, { recursive: true });
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version } = await fetchLatestBaileysVersion();

  sock = makeWASocket({
    version,
    auth: state,
    printQRInTerminal: false,
    logger: pino({ level: 'silent' }),
    browser: ['KM7 ERP', 'Chrome', '1.0.0'],
    syncFullHistory: false,
  });

  sock.ev.on('creds.update', saveCreds);
  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    log(`Event pesan masuk: type=${type}, total=${messages.length}.`);
    if (type !== 'notify') return;
    for (const message of messages) await handleInboundMessage(message, sock);
  });

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      lastQr = qr;
      log('Scan QR di bawah dengan WhatsApp → Perangkat Tertaut:');
      qrcode.generate(qr, { small: true });
      log('(atau buka http://localhost:' + PORT + '/qr untuk mengambil string QR-nya)');
    }

    if (connection === 'open') {
      connected = true;
      connectedAt = new Date().toISOString();
      lastQr = null;
      lastError = null;
      meJid = sock.user?.id ?? null;
      log(`Terhubung ke WhatsApp sebagai ${meJid}`);
      // Jangan await agar proses koneksi WhatsApp tidak tertahan route Next.js.
      void warmErpInbound();
    }

    if (connection === 'close') {
      connected = false;
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const loggedOut = statusCode === DisconnectReason.loggedOut;
      lastError = lastDisconnect?.error?.message ?? null;
      log(`Koneksi tertutup (code=${statusCode}).`);

      if (loggedOut) {
        await resetLoggedOutSession();
      } else {
        log('Menyambung ulang dalam 3 detik...');
        scheduleReconnect();
      }
    }
  });
}

/**
 * Buat ulang koneksi WhatsApp (tanpa menghapus sesi yang sudah tertaut) agar
 * QR baru tersedia. Dipakai tombol "QR Baru" di dashboard Admin.
 */
async function restartForQr() {
  if (connected) {
    return { ok: true, connected: true, hasQr: false, lastError: null };
  }

  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  const previous = sock;
  sock = null;
  if (previous) {
    try {
      previous.ev.removeAllListeners('connection.update');
      previous.ev.removeAllListeners('messages.upsert');
      previous.ev.removeAllListeners('creds.update');
      await previous.end(undefined);
    } catch {
      /* socket lama mungkin sudah tertutup */
    }
  }

  lastQr = null;
  lastError = null;
  await startSock();
  await new Promise((resolve) => setTimeout(resolve, 1_500));

  return { ok: true, connected, hasQr: Boolean(lastQr), lastError };
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1e6) reject(new Error('Body terlalu besar.'));
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Body bukan JSON yang valid.'));
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const send = (code, payload) => {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(payload));
  };

  try {
    if (url.pathname === '/status') {
      return send(200, {
        ok: true,
        connected,
        connectedAt,
        me: meJid,
        hasQr: Boolean(lastQr),
        lastError,
      });
    }

    if (url.pathname === '/qr') {
      if (connected) return send(200, { ok: true, connected: true });
      if (!lastQr) return send(404, { ok: false, message: 'QR belum tersedia, tunggu beberapa detik.' });
      return send(200, { ok: true, qr: lastQr });
    }

    // Halaman QR lokal agar dapat dipindai tanpa perlu mengakses terminal.
    if (url.pathname === '/qr.svg') {
      if (connected) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end('<!doctype html><title>KM7 WA Gateway</title><p>WhatsApp sudah terhubung.</p>');
      }
      if (!lastQr) return send(404, { ok: false, message: 'QR belum tersedia, tunggu beberapa detik.' });
      const svg = await QRCode.toString(lastQr, { type: 'svg', margin: 2, errorCorrectionLevel: 'M' });
      res.writeHead(200, {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      });
      return res.end(svg);
    }

    if (url.pathname === '/restart' && req.method === 'POST') {
      if (TOKEN && req.headers.authorization !== `Bearer ${TOKEN}`) {
        return send(401, { ok: false, message: 'Token gateway tidak valid.' });
      }
      const status = await restartForQr();
      log(status.hasQr ? 'QR baru dibuat untuk pairing.' : 'Permintaan QR baru selesai.');
      return send(200, status);
    }

    if (url.pathname === '/send' && req.method === 'POST') {
      if (TOKEN && req.headers.authorization !== `Bearer ${TOKEN}`) {
        return send(401, { ok: false, message: 'Token gateway tidak valid.' });
      }
      if (!connected || !sock) {
        return send(503, { ok: false, message: 'Gateway belum terhubung. Scan QR dulu.' });
      }

      const body = await readJson(req);
      const to = normalizeTo(body.to);
      if (!to || !body.message) {
        return send(400, { ok: false, message: '"to" dan "message" wajib diisi.' });
      }

      await sock.sendMessage(to, { text: String(body.message) });
      log(`Pesan terkirim ke ${to}`);
      return send(200, { ok: true, to });
    }

    return send(404, { ok: false, message: 'Rute tidak dikenal.' });
  } catch (err) {
    lastError = err.message;
    return send(500, { ok: false, message: err.message });
  }
});

// Gateway hanya menerima koneksi dari komputer lokal. Jangan mengekspos API
// ini ke internet karena ia memegang sesi WhatsApp dan token pengirim.
server.listen(PORT, '127.0.0.1', () => {
  log(`Gateway jalan di http://localhost:${PORT}`);
  log(connected ? 'Sudah terhubung.' : 'Menghubungkan ke WhatsApp...');
});

startSock().catch((e) => log(`Gagal memulai: ${e.message}`));
