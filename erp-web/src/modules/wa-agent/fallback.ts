/**
 * Fallback WA Agent tanpa LLM.
 *
 * Dipakai saat `GOOGLE_GENERATIVE_AI_API_KEY` belum diisi atau provider LLM
 * sedang gagal. Semua jawaban jadwal/status memakai database asli — tidak ada
 * slot atau harga yang dikarang. Percakapan tetap ramah dan dibatasi hanya
 * untuk topik KM7.
 *
 * Fallback ini juga membaca riwayat chat supaya pertanyaan lanjutan seperti
 * "kalau harganya?" atau "kalau Senin depan?" tetap nyambung dengan konteks
 * lapangan/tanggal/jam yang dibahas sebelumnya.
 */

import { bookingService } from '../booking/booking.service';
import { getBookingByCode } from '@/lib/repo/booking.repo';
import { pricingService } from '../pricing/pricing';
import { createExternalRevenue } from '@/lib/repo/finance.repo';
import { createExpense } from '@/lib/repo/expense.repo';
import { syncCashLedgerSummary, syncPendingSheets } from '@/modules/automation/sheets-sync.service';
import { Prisma } from '@prisma/client';
import { isFinanceReporter, normalizePhone } from './finance-auth';
import { paymentMethodLabel, paymentStageLabel } from '@/lib/payment-label';
import { todayISO } from '@/lib/date';
import { formatDateID, resolveNaturalDate } from './date-parse';

const pad = (h: number) => String(h).padStart(2, '0');
const rupiah = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`;

const OUT_OF_CONTEXT =
  /(politik|presiden|pemilu|agama|resep|masak|kesehatan|dokter|obat|investasi|saham|crypto|bitcoin|utang|pinjol|berita|cuaca|ramalan|zodiak|puisi|cerita|coding|program|javascript|python|pr matematika|tugas sekolah|kuliah|film|lagu|game online|jodoh|pacar)/i;

const GREETING = /^(hai|hi|hallo|halo|hello|selamat (pagi|siang|sore|malam)|assalamualaikum|permisi|p)\b/i;

type HistoryMessage = { role: 'user' | 'assistant'; content: string };

interface ChatContext {
  field: 'A' | 'B' | null;
  date: string | null;
  startHour?: number;
  endHour?: number;
  name: string | null;
}

/** Ambil tanggal dari bahasa sehari-hari ("besok", "minggu depan", "tgl 14"). */
function parseDate(text: string): string | null {
  return resolveNaturalDate(text);
}

function parseField(text: string): 'A' | 'B' | null {
  const match = text.match(/lapangan\s*([ab])\b/i);
  if (match) return match[1].toUpperCase() as 'A' | 'B';
  return null;
}

/** Ambil rentang jam, mendukung "jam 7 malam", "19:00-21:00", "jam 19". */
function parseHours(text: string): { startHour?: number; endHour?: number } {
  const lower = text.toLowerCase();
  // Jangan sampai tanggal ISO (2026-11-10) terbaca sebagai rentang jam.
  const cleaned = lower.replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ');
  const range = cleaned.match(/(\d{1,2})(?::00)?\s*(?:-|sampai|sd|s\/d|hingga)\s*(\d{1,2})(?::00)?/);
  const single = cleaned.match(/(?:jam|pukul)\s*(\d{1,2})/);
  const adjust = (h: number) => {
    if (h >= 1 && h <= 6 && /(malam|sore|petang)/.test(lower)) return h + 12;
    if (h >= 1 && h <= 11 && /malam/.test(lower)) return h + 12;
    return h;
  };

  if (range) {
    let start = adjust(Number(range[1]));
    let end = adjust(Number(range[2]));
    if (end <= start) end += 12;
    if (start <= 23 && end <= 24) return { startHour: start, endHour: end };
  }
  if (single) {
    const start = adjust(Number(single[1]));
    return { startHour: start, endHour: start + 1 };
  }
  return {};
}

function parseParkingAmount(text: string): number {
  return parseCashAmount(text);
}

function parseCashAmount(text: string): number {
  const normalized = text.replace(/\bKM7-[A-Z0-9-]+\b/gi, '').replace(/\b(?:tim|team)\s+[a-z0-9-]+\b/gi, '');
  const explicit = normalized.match(/\b(?:rp|idr)\s*(\d[\d.,]*)\s*(rb|ribu|k|jt|juta)?/i);
  const match = explicit ?? normalized.match(/(\d[\d.,]*)\s*(rb|ribu|k|jt|juta)\b/i) ?? normalized.match(/\b(\d[\d.,]*)\b/);
  if (!match) return 0;
  const unit = (match[2] || '').toLowerCase();
  let amount = Number(unit ? match[1].replace(',', '.') : match[1].replace(/[.,]/g, ''));
  if (['rb', 'ribu', 'k'].includes(unit)) amount *= 1_000;
  if (['jt', 'juta'].includes(unit)) amount *= 1_000_000;
  return Number.isSafeInteger(amount) ? amount : 0;
}

function parseFieldTeam(text: string): string | null {
  const match = text.match(/\b(?:tim|team)\s+([a-z0-9-]+(?:\s+[a-z0-9-]+){0,2})/i);
  if (!match) return null;
  // Buang kata kunci laporan yang ikut tertangkap, mis. "A DP" atau
  // "Garuda transfer" agar nama tim tetap bersih.
  const cleaned = match[1]
    .replace(/\b(?:dp|pelunasan|lunas|tunai|transfer|tf|bank|qris|rp|sebesar|senilai)\b.*$/i, '')
    .trim();
  return cleaned ? cleaned.toUpperCase().replace(/\s+/g, ' ') : null;
}

/** Metode pembayaran pada laporan petugas; default tunai seperti sebelumnya. */
function parsePaymentMethod(text: string): 'TUNAI' | 'TRANSFER' {
  return /\b(transfer|tf|bank|qris|non.?tunai)\b/i.test(text) ? 'TRANSFER' : 'TUNAI';
}

async function handleFieldCashReport(text: string, fromPhone: string) {
  const lower = text.toLowerCase();
  const amount = parseCashAmount(text);
  if (amount <= 0) return 'Sebutkan nominal laporan, misalnya: pendapatan Tim A DP Rp300.000 tunai atau pelunasan Tim A transfer Rp200.000.';
  const phone = normalizePhone(fromPhone);
  if (!(await isFinanceReporter(phone))) return `Maaf, nomor ${phone} belum terdaftar sebagai petugas pelapor kas KM7.`;
  const isParking = /parkir/.test(lower);
  const parkingShift = isParking ? resolveParkingShift(text) : null;
  if (isParking && !parkingShift) return 'Pengeluaran parkir ini untuk shift pagi (06.00–14.00) atau malam (14.00–23.59)?';
  const team = parseFieldTeam(text) ?? (isParking ? parkingShift : null);
  if (!team) return 'Sebutkan nama tim agar laporan tidak tercampur, misalnya Tim A.';
  const date = todayISO();
  if (/pengeluaran|belanja|biaya keluar/.test(lower)) {
    try {
      const record = await createExpense({
        kategori: 'OPERASIONAL', deskripsi: `Kas ${/parkir/.test(lower) ? 'parkir' : 'lapangan'} Tim ${team} · ${text.slice(0, 160)}`,
        nominal: amount, ledgerCode: /parkir/.test(lower) ? 'KAS_PARKIR' : 'KAS_LAPANGAN', aktorName: phone,
        reportKey: `${/parkir/.test(lower) ? 'PARKING' : 'FIELD'}:${date}:${team}:EXPENSE`,
      });
      void syncPendingSheets(100).catch(() => undefined);
      const ledgerId = /parkir/.test(lower) ? 'KAS_PARKIR' : 'KAS_LAPANGAN';
      void syncCashLedgerSummary(date, ledgerId).catch(() => undefined);
      return `Pengeluaran kas ${/parkir/.test(lower) ? 'parkir' : 'lapangan'} Tim ${team} ${rupiah(record.nominal)} sudah dicatat sebagai laporan sementara.`;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return `Laporan pengeluaran Tim ${team} hari ini sudah dimasukkan.`;
      throw error;
    }
  }

  const stage = /pelunasan|lunas/.test(lower) ? 'PELUNASAN' : /\bdp\b|down.?payment/.test(lower) ? 'DP' : null;
  if (!stage) return 'Laporan pendapatan ini DP atau pelunasan? Contoh: pendapatan Tim A DP Rp300.000 tunai.';
  const method = parsePaymentMethod(text);
  const stageLabel = paymentStageLabel(stage);
  const methodLabel = paymentMethodLabel(method);
  const bookingCode = text.match(/\bKM7-[A-Z0-9-]+/i)?.[0]?.toUpperCase();
  if (bookingCode) {
    const booking = await getBookingByCode(bookingCode);
    if (!booking) return `Kode booking ${bookingCode} tidak ditemukan. Periksa kode booking terlebih dahulu.`;
    return `Pembayaran booking ${bookingCode} dicatat melalui verifikasi DP/pelunasan di ERP. Laporan kas terpisah ditolak agar pembayaran tidak terhitung dua kali.`;
  }
  if (/\bbooking\b|reservasi/i.test(text)) {
    return 'Pembayaran booking dicatat otomatis setelah verifikasi DP/pelunasan di ERP. Gunakan kode booking pada menu pembayaran agar tidak tercatat dua kali.';
  }
  try {
    const record = await createExternalRevenue({
      kategori: `FIELD_${stage}`, deskripsi: `${stageLabel} lapangan Tim ${team} · ${methodLabel}`,
      nominal: amount, tanggal: date, sumber: 'WHATSAPP_AI', metode: method,
      status: 'VERIFIED', reportedByPhone: phone, reportKey: `FIELD:${date}:${team}:${stage}`,
    });
    void syncPendingSheets(100).catch(() => undefined);
    void syncCashLedgerSummary(date, 'KAS_LAPANGAN').catch(() => undefined);
    return `${stageLabel} pendapatan Tim ${team} ${rupiah(record.nominal)} via ${methodLabel} sudah dicatat sebagai laporan sementara.`;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return `${stageLabel} pendapatan Tim ${team} hari ini sudah dimasukkan; laporan kedua ditolak.`;
    throw error;
  }
}

/** Format daftar slot supaya mudah dibaca di chat. */
function formatSlots(slots: { hour: number; status: string; price: number }[]): string {
  const available = slots.filter((s) => s.status === 'AVAILABLE');
  if (available.length === 0) {
    return 'Untuk tanggal itu semua slot sudah terisi. Boleh coba tanggal lain, Kak?';
  }
  const list = available.map((s) => `${pad(s.hour)}:00`).join(', ');
  return `slot yang masih kosong: ${list} WIB.`;
}

function dayTypeLabel(dayType: 'MONDAY' | 'WEEKDAY' | 'WEEKEND_HOLIDAY'): string {
  if (dayType === 'MONDAY') return 'Senin';
  if (dayType === 'WEEKEND_HOLIDAY') return 'weekend/libur';
  return 'weekday';
}

function resolveParkingShift(text: string): 'PAGI' | 'MALAM' | null {
  const lower = text.toLowerCase();
  if (/\b(pagi|siang)\b/.test(lower)) return 'PAGI';
  if (/\b(malam|malem|sore)\b/.test(lower)) return 'MALAM';
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
  if (hour >= 6 && hour < 14) return 'PAGI';
  if (hour >= 14 && hour < 24) return 'MALAM';
  return null;
}

async function handleParking(text: string, fromPhone: string) {
  const nominal = parseParkingAmount(text);
  if (nominal <= 0) return null;
  const shift = resolveParkingShift(text);
  if (!shift) return 'Laporan ini untuk parkir shift pagi (06.00–14.00) atau malam (14.00–23.59), Kak?';
  const phone = normalizePhone(fromPhone);
  if (!(await isFinanceReporter(phone))) {
    return `Maaf Kak, nomor ${phone} belum terdaftar sebagai staf keuangan KM7. Silakan hubungi admin untuk mendapatkan akses pencatatan parkir.`;
  }
  const tanggal = todayISO();
  let record;
  try {
    record = await createExternalRevenue({
    kategori: 'PARKING',
    deskripsi: `Parkir ${shift} · Laporan via WhatsApp`,
    nominal,
    tanggal,
    reportKey: `PARKING:${tanggal}:${shift}`,
    sumber: 'WHATSAPP_AI',
    metode: 'TUNAI',
    status: 'VERIFIED',
    reportedByPhone: phone,
  });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return `Laporan pendapatan tim parkir shift ${shift.toLowerCase()} sudah dimasukkan. Tidak perlu dilaporkan ulang, Kak.`;
    }
    throw error;
  }
  void syncPendingSheets(100).catch(() => undefined);
  void syncCashLedgerSummary(tanggal, 'KAS_PARKIR').catch(() => undefined);
  return `Siap Kak, setoran parkir shift ${shift.toLowerCase()} ${rupiah(record.nominal)} sudah dicatat di ERP KM7. Terima kasih ya! 🚗`;
}

async function handleStatus(text: string) {
  const code = text.match(/KM7-[A-Z0-9-]+/i);
  if (!code) return null;
  const booking = await getBookingByCode(code[0].toUpperCase());
  if (!booking) {
    return `Kode booking ${code[0].toUpperCase()} tidak saya temukan, Kak. Coba periksa lagi kode dari pesan konfirmasi ya.`;
  }
  const paid = booking.payment?.status === 'PAID';
  const tanggal = formatDateID(booking.bookingDate.toISOString().slice(0, 10));
  return (
    `Saya temukan booking ${booking.bookingCode} ya Kak.\n` +
    `Lapangan ${booking.field.name} · ${tanggal} · ${pad(booking.startHour)}:00-${pad(booking.endHour)}:00 WIB\n` +
    `Total: ${rupiah(booking.totalAmount)}\n` +
    `Status: ${booking.status}${paid ? ' (sudah lunas)' : ' (belum lunas)'}.` +
    (booking.status === 'CANCELLED' ? '\nBooking ini sudah dibatalkan.' : '')
  );
}

/** Ambil nama pelanggan dari pola "nama Budi Santoso". */
function parseCustomerName(text: string): string | null {
  const match = text.match(/\bnama\s+([a-zA-Z.' ]{2,60})/i);
  if (!match) return null;
  const name = match[1]
    .replace(/\b(hp|no|nomor|wa|whatsapp|telp|telepon)\b.*$/i, '')
    .trim();
  return name.length >= 2 ? name : null;
}

function parseCustomerPhone(text: string): string | null {
  const match = text.match(/(?:\+?62|0)8\d{7,12}/);
  return match ? normalizePhone(match[0]) : null;
}

/**
 * Kumpulkan konteks dari pesan-pesan pelanggan terakhir. Pesan terbaru menimpa
 * konteks lama, sehingga "kalau Senin?" tetap memakai lapangan/jam yang tadi.
 */
function collectContext(text: string, history: HistoryMessage[]): ChatContext {
  const ctx: ChatContext = { field: null, date: null, name: null };
  const userTexts = [
    ...history
      .filter((m) => m.role === 'user' && m.content?.trim())
      .slice(-8)
      .map((m) => m.content),
    text,
  ];

  for (const item of userTexts) {
    const field = parseField(item);
    if (field) ctx.field = field;

    const date = parseDate(item);
    if (date) ctx.date = date;

    const { startHour, endHour } = parseHours(item);
    if (startHour !== undefined) {
      ctx.startHour = startHour;
      ctx.endHour = endHour;
    }

    const name = parseCustomerName(item);
    if (name) ctx.name = name;
  }

  return ctx;
}

/**
 * Buat booking dari chat. Bila data belum lengkap, tanyakan satu per satu
 * dengan ramah — jangan pernah membuat booking setengah data.
 */
async function handleBooking(text: string, fromPhone: string, ctx: ChatContext) {
  const field = parseField(text) ?? ctx.field;
  const date = parseDate(text) ?? ctx.date;
  const currentHours = parseHours(text);
  const startHour = currentHours.startHour ?? ctx.startHour;
  const endHour = currentHours.endHour ?? ctx.endHour;
  const name = parseCustomerName(text) ?? ctx.name;
  const phone = parseCustomerPhone(text) ?? normalizePhone(fromPhone);

  const missing: string[] = [];
  if (!field) missing.push('lapangan (A atau B)');
  if (!date) missing.push('tanggal main (contoh: besok atau 2026-11-05)');
  if (!startHour || !endHour) missing.push('jam main (contoh: 19-21)');
  if (!name) missing.push('nama pemesan');

  if (missing.length > 0) {
    return (
      `Siap Kak, saya bantu booking. Boleh lengkapi dulu: ${missing.join(', ')}.\n` +
      'Contoh: "booking lapangan A besok jam 19-21 nama Budi hp 081234567890".'
    );
  }

  const result = await bookingService.createBooking({
    fieldName: field!,
    bookingDate: date!,
    startHour: startHour!,
    endHour: endHour!,
    customerName: name!,
    customerPhone: phone,
    bookingSource: 'WHATSAPP',
  });

  if (!result.success) {
    return `Maaf Kak, booking belum berhasil: ${result.message} Boleh pilih jam atau tanggal lain?`;
  }

  return (
    `Booking berhasil, Kak! ✅\n` +
    `Kode: ${result.bookingCode}\n` +
    `Lapangan ${field} · ${formatDateID(date!)} · ${pad(startHour!)}:00-${pad(endHour!)}:00 WIB\n` +
    `Total: ${rupiah(result.totalAmount ?? 0)}\n` +
    'Simpan kode ini ya. Pembayaran dapat dilakukan via transfer/tunai, lalu admin akan mengonfirmasi status lunas.'
  );
}

async function handleAvailability(
  date: string,
  field: 'A' | 'B' | null,
  startHour?: number
) {
  const dayLabel = dayTypeLabel(pricingService.getDayType(date));

  if (field && startHour !== undefined) {
    const slots = await bookingService.getAvailability(field, date);
    const target = slots.find((s) => s.hour === startHour);
    const rate = pricingService.ratePer2Hours(date, startHour);

    if (target?.status === 'AVAILABLE') {
      return (
        `Untuk Lapangan ${field} pada ${formatDateID(date)} (${dayLabel}), ` +
        `jam ${pad(startHour)}:00 masih kosong, Kak. ⚽\n` +
        `Tarif jam tersebut ${rupiah(rate)} per 2 jam. Mau saya bantu booking?`
      );
    }

    const nearest = slots
      .filter((s) => s.status === 'AVAILABLE')
      .sort((a, b) => Math.abs(a.hour - startHour) - Math.abs(b.hour - startHour))
      .slice(0, 4);

    if (nearest.length === 0) {
      return `Maaf Kak, Lapangan ${field} pada ${formatDateID(date)} sudah penuh untuk semua jam. Boleh coba tanggal lain?`;
    }

    const alternatif = nearest.map((s) => `${pad(s.hour)}:00`).join(', ');
    return (
      `Jam ${pad(startHour)}:00 di Lapangan ${field} pada ${formatDateID(date)} sudah terisi, Kak. ` +
      `Yang masih dekat: ${alternatif} WIB. Mau pindah ke salah satu jam itu? ⚽`
    );
  }

  if (field) {
    const slots = await bookingService.getAvailability(field, date);
    return (
      `Oke, saya cek ya, Kak. ⚽ Untuk Lapangan ${field} pada ${formatDateID(date)} (${dayLabel}), ${formatSlots(slots)}\n` +
      'Mau saya bantu cek jam tertentu atau lanjut booking?'
    );
  }

  const [a, b] = await Promise.all([
    bookingService.getAvailability('A', date),
    bookingService.getAvailability('B', date),
  ]);

  if (startHour !== undefined) {
    const sa = a.find((s) => s.hour === startHour);
    const sb = b.find((s) => s.hour === startHour);
    const status = (slot: { status: string } | undefined) =>
      slot?.status === 'AVAILABLE' ? 'masih kosong' : 'sudah terisi';
    return (
      `Untuk ${formatDateID(date)} jam ${pad(startHour)}:00:\n` +
      `• Lapangan A — ${status(sa)}\n` +
      `• Lapangan B — ${status(sb)}\n` +
      'Mau saya bantu lanjut booking di salah satunya, Kak? ⚽'
    );
  }

  return (
    `Oke, ini jadwal untuk ${formatDateID(date)} (${dayLabel}), Kak:\n` +
    `• Lapangan A — ${formatSlots(a)}\n` +
    `• Lapangan B — ${formatSlots(b)}\n` +
    'Mau main di lapangan mana dan jam berapa, Kak?'
  );
}

async function handlePrice(date: string | null, startHour?: number) {
  const d = date ?? todayISO();
  const dayType = pricingService.getDayType(d);
  const bands =
    dayType === 'WEEKEND_HOLIDAY'
      ? [
          { label: '06.00–10.00', hour: 8 },
          { label: '10.00–16.00', hour: 12 },
          { label: '16.00–22.00', hour: 18 },
          { label: '22.00–24.00', hour: 23 },
        ]
      : [
          { label: '06.00–16.00', hour: 8 },
          { label: '16.00–22.00', hour: 18 },
          { label: '22.00–24.00', hour: 23 },
        ];

  const lines = bands
    .map((band) => {
      const rate = pricingService.ratePer2Hours(d, band.hour);
      return `• ${band.label}: ${rupiah(rate)} / 2 jam`;
    })
    .join('\n');

  const specific =
    startHour !== undefined
      ? `\n\nUntuk jam ${pad(startHour)}:00, tarifnya ${rupiah(
          pricingService.ratePer2Hours(d, startHour)
        )} per 2 jam ya Kak.`
      : '';

  const label = date ? formatDateID(d) : `hari ini, ${formatDateID(d)}`;

  return (
    `Siap Kak, ini tarif Lapangan KM7 untuk ${label} (${dayTypeLabel(dayType)}):\n` +
    `${lines}${specific}\n\n` +
    'Booking per jam dihitung pro-rata dari tarif 2 jam tersebut. Mau saya cek slot kosong di tanggal itu? ⚽'
  );
}

/**
 * Jalankan fallback. Mengembalikan teks balasan, atau `null` bila pesan tidak
 * dapat dipetakan (pemanggil memakai jawaban default yang ramah).
 */
export async function runFallbackAgent(
  text: string,
  fromPhone: string,
  history: HistoryMessage[] = []
): Promise<{ replyText: string; toolCalls: string[] } | null> {
  const lower = text.toLowerCase().trim();
  const ctx = collectContext(text, history);
  const contextDate = parseDate(text) ?? ctx.date;
  const contextField = parseField(text) ?? ctx.field;
  const currentHours = parseHours(text);
  let contextHour = currentHours.startHour ?? ctx.startHour;

  const lastAssistantReply = history.filter((message) => message.role === 'assistant').at(-1)?.content ?? '';
  const pendingParkingReport = /shift pagi|sebutkan nominal/i.test(lastAssistantReply)
    ? history.slice().reverse().find((message) => message.role === 'user' && /parkir/i.test(message.content))
    : undefined;
  const parkingContinuation = pendingParkingReport && /^(pagi|siang|malam|malem|sore|rp\s*\d|\d)/i.test(lower);
  const parkingText = parkingContinuation ? `${pendingParkingReport.content} ${text}` : text;
  if (/parkir/i.test(parkingText) && /pengeluaran|belanja|biaya keluar/i.test(parkingText)) {
    const reply = await handleFieldCashReport(parkingText, fromPhone);
    return { replyText: reply, toolCalls: ['lapor_pengeluaran_parkir'] };
  }
  if (/parkir/.test(lower) || parkingContinuation) {
    const reply = await handleParking(parkingText, fromPhone);
    if (reply) return { replyText: reply, toolCalls: ['lapor_pendapatan_parkir'] };
  }

  const pendingFieldReport = history.slice().reverse().find((message) => message.role === 'user' && /(?:kas\s+lapangan|pendapatan\s+tim|pengeluaran\s+tim|lapor\s+(?:kas|pendapatan|pengeluaran))/i.test(message.content));
  const fieldCashIntent = /(?:kas\s+lapangan|pendapatan\s+tim|pengeluaran\s+tim|tim\s+[a-z0-9-]+.*(?:\bdp\b|pelunasan|lunas|pengeluaran))/i.test(text);
  const pendingCashClarification = /laporan pendapatan ini dp atau pelunasan|sebutkan nama tim|sebutkan nominal laporan|laporan kas lapangan/i.test(lastAssistantReply);
  if (fieldCashIntent || (pendingFieldReport && pendingCashClarification && (/^(dp|pelunasan|lunas|pengeluaran|belanja)\b/i.test(lower) || parseCashAmount(text) > 0 || parseFieldTeam(text)))) {
    const reportText = fieldCashIntent ? text : `${pendingFieldReport?.content ?? ''} ${text}`;
    const reply = await handleFieldCashReport(reportText, fromPhone);
    return { replyText: reply, toolCalls: ['lapor_kas_lapangan'] };
  }

  const status = await handleStatus(text);
  if (status) return { replyText: status, toolCalls: ['cek_status_pesanan'] };

  if (OUT_OF_CONTEXT.test(lower)) {
    return {
      replyText:
        'Maaf Kak, saya hanya bisa membantu layanan KM7 Minisoccer seperti booking, jadwal, tarif, fasilitas, lokasi, status booking, atau laporan parkir staf. ' +
        'Ada yang ingin dibantu terkait KM7? ⚽',
      toolCalls: [],
    };
  }

  const lastAssistant = history.filter((m) => m.role === 'assistant').slice(-1)[0]?.content ?? '';
  const wasBookingFlow = /boleh lengkapi dulu|booking belum berhasil|data booking/i.test(lastAssistant);
  const asksClock = /jam\s+berapa|berapa\s+jam/.test(lower);
  // "jam berapa yang kosong?" menanyakan semua slot, bukan mengulang jam terakhir.
  if (asksClock) contextHour = undefined;
  const wantsPrice =
    !asksClock && /(harga|tarif|biaya|berapa|price)/.test(lower);
  const wantsBooking = /(booking|reservasi|pesan lapangan|sewa lapangan|mau main|mau sewa)/.test(lower);
  const wantsSchedule =
    /(kosong|jadwal|slot|tersedia|available|main|sewa)/.test(lower) ||
    (!wantsPrice &&
      /^(kalau|kalo|klo|terus|trus|yang|jam|tanggal|tgl|hari)\b/.test(lower) &&
      Boolean(contextDate || contextField || contextHour));
  const isShortYes = /^(ya|iya|yup|boleh|oke|ok|sip|gas|mau|bisa)\b/.test(lower);

  if (wantsBooking || (wasBookingFlow && (contextDate || contextField || contextHour || ctx.name))) {
    const reply = await handleBooking(text, fromPhone, ctx);
    return {
      replyText: reply,
      toolCalls: reply.startsWith('Booking berhasil') ? ['buat_booking_lapangan'] : [],
    };
  }

  if (wantsPrice) {
    const reply = await handlePrice(contextDate, contextHour);
    return { replyText: reply, toolCalls: [] };
  }

  if (/(jam buka|buka jam|operasional|tutup jam)/.test(lower)) {
    return {
      replyText:
        'Jam operasional KM7, Kak: setiap hari 06.00-24.00 WIB. Mau saya cek slot untuk tanggal tertentu?',
      toolCalls: [],
    };
  }

  if (/(fasilitas|shower|kamar mandi|musholla|wifi|alamat|lokasi|dimana|di mana)/.test(lower)) {
    return {
      replyText:
        'KM7 Minisoccer ada di Jl. Raya Serpong KM.7 No.28, Pondok Jagung, Serpong Utara, Tangerang Selatan, Kak. 🏟️\n' +
        'Fasilitasnya: shower, ruang ganti, musholla, free Wi-Fi, serta parkir mobil & motor yang luas.',
      toolCalls: [],
    };
  }

  if (wantsSchedule || (isShortYes && contextDate)) {
    if (!contextDate) {
      return {
        replyText:
          `Siap Kak, saya bantu cek jadwal${contextField ? ` Lapangan ${contextField}` : ''}. ` +
          'Boleh sebutkan tanggalnya? Misalnya "besok", "minggu depan", atau "14 November". ⚽',
        toolCalls: [],
      };
    }
    const reply = await handleAvailability(contextDate, contextField, contextHour);
    return { replyText: reply, toolCalls: ['cek_slot_lapangan'] };
  }

  if (GREETING.test(lower) && lower.length <= 24) {
    return {
      replyText:
        'Hai, Kak! 👋 Saya asisten virtual KM7.\n\nMau cek jadwal, tanya tarif, atau cari lapangan untuk main? Tinggal tulis kebutuhan Kakak ya.',
      toolCalls: [],
    };
  }

  if (/^(makasih|terima kasih|thanks|thank you|tks|thx)\b/.test(lower)) {
    return {
      replyText:
        'Sama-sama, Kak. Senang bisa bantu 😊\n\nKalau nanti mau cek slot atau lanjut booking, tinggal chat lagi ya.',
      toolCalls: [],
    };
  }

  // Pertanyaan lanjutan yang menyebut tanggal/lapangan/jam tetap dianggap cek jadwal.
  if (contextDate && (contextField || contextHour)) {
    const reply = await handleAvailability(contextDate, contextField, contextHour);
    return { replyText: reply, toolCalls: ['cek_slot_lapangan'] };
  }

  return {
    replyText:
      'Maaf Kak, saya belum sepenuhnya menangkap maksudnya. Kalau soal jadwal atau harga, boleh sebutkan lapangan dan tanggalnya? ' +
      'Contoh: "Lapangan A minggu depan jam 7 malam masih kosong?" ⚽',
    toolCalls: [],
  };
}
