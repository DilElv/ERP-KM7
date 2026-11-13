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
import { n8nAutomationService } from '../automation/n8n.service';
import { isFinanceReporter, normalizePhone } from './finance-auth';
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
  const match = text.match(/(\d+[\d.,]*)\s*(rb|ribu|k|jt|juta)?/i);
  if (!match) return 0;
  let raw = match[1].replace(/[.,]/g, '');
  const unit = (match[2] || '').toLowerCase();
  if (unit === 'jt' || unit === 'juta') raw += '000000';
  else if (unit === 'rb' || unit === 'ribu' || unit === 'k') raw += '000';
  return parseInt(raw, 10) || 0;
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

async function handleParking(text: string, fromPhone: string) {
  const nominal = parseParkingAmount(text);
  if (nominal <= 0) return null;
  const phone = normalizePhone(fromPhone);
  if (!(await isFinanceReporter(phone))) {
    return `Maaf Kak, nomor ${phone} belum terdaftar sebagai staf keuangan KM7. Silakan hubungi admin untuk mendapatkan akses pencatatan parkir.`;
  }
  const record = await createExternalRevenue({
    kategori: 'PARKING',
    deskripsi: 'Laporan parkir via WhatsApp',
    nominal,
    sumber: 'WHATSAPP_AI',
    metode: 'TUNAI',
    status: 'VERIFIED',
    reportedByPhone: phone,
  });
  await n8nAutomationService.notifyExternalRevenue({
    transactionId: record.id,
    type: 'PARKING',
    amount: record.nominal,
    description: record.deskripsi,
    reportedByPhone: phone,
    reportedAt: new Date().toISOString(),
    ledgerId: 'KAS_PARKIR',
    cashLedger: 'KAS_PARKIR',
    sheetTab: 'Kas Parkir',
  });
  return `Siap Kak, setoran parkir ${rupiah(record.nominal)} sudah saya catat di ERP KM7. Terima kasih ya! 🚗`;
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

  if (/parkir/.test(lower)) {
    const reply = await handleParking(text, fromPhone);
    if (reply) return { replyText: reply, toolCalls: ['lapor_pendapatan_parkir'] };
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
