/**
 * Penafsir tanggal bahasa Indonesia untuk WA Agent.
 *
 * LLM tetap dibantu konteks tanggal di system prompt, tetapi parser ini dipakai
 * fallback dan validasi agar frasa seperti "minggu depan", "senin depan",
 * "besok", "lusa", atau "tanggal 14" tidak salah jatuh ke minggu ini.
 */

import { todayISO } from '@/lib/date';

const DAY_MS = 86_400_000;

const DAY_NAMES: Record<string, number> = {
  minggu: 0,
  senin: 1,
  selasa: 2,
  rabu: 3,
  kamis: 4,
  jumat: 5,
  "jum'at": 5,
  sabtu: 6,
};

const MONTH_NAMES: Record<string, number> = {
  januari: 1,
  jan: 1,
  februari: 2,
  feb: 2,
  maret: 3,
  mar: 3,
  april: 4,
  apr: 4,
  mei: 5,
  may: 5,
  juni: 6,
  jun: 6,
  juli: 7,
  jul: 7,
  agustus: 8,
  agu: 8,
  ags: 8,
  september: 9,
  sep: 9,
  oktober: 10,
  okt: 10,
  november: 11,
  nov: 11,
  desember: 12,
  des: 12,
};

function toUtc(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function isoOf(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDaysISO(iso: string, days: number): string {
  return isoOf(new Date(toUtc(iso).getTime() + days * DAY_MS));
}

export function dayOfWeek(iso: string): number {
  return toUtc(iso).getUTCDay();
}

function validISO(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return isoOf(date);
}

/** Senin pada minggu kalender berikutnya. */
function startOfNextWeek(base: string): string {
  const dow = dayOfWeek(base); // 0=Minggu, 1=Senin
  const daysToNextMonday = ((8 - dow) % 7) || 7;
  return addDaysISO(base, daysToNextMonday);
}

function dayInNextWeek(base: string, targetDay: number): string {
  const monday = startOfNextWeek(base);
  const offset = (targetDay + 6) % 7; // Senin=0 ... Minggu=6
  return addDaysISO(monday, offset);
}

/** Cari nama hari pertama dalam teks, mis. "senin", "hari jumat". */
function findDayName(lower: string): { day: number; index: number } | null {
  const match = lower.match(/\b(?:hari\s+)?(minggu|senin|selasa|rabu|kamis|jumat|jum'at|sabtu)\b/);
  if (!match || match.index === undefined) return null;
  return { day: DAY_NAMES[match[1]], index: match.index };
}

/**
 * Ubah ekspresi tanggal sehari-hari menjadi `YYYY-MM-DD`.
 * Mengembalikan `null` bila teks tidak menyebut tanggal.
 */
export function resolveNaturalDate(text: string, base: string = todayISO()): string | null {
  const lower = text.toLowerCase().replace(/\s+/g, ' ').trim();

  // 1) Tanggal ISO eksplisit.
  const iso = lower.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) {
    const result = validISO(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    if (result) return result;
  }

  // 2) "10 November" / "10 Nov 2026".
  const monthDay = lower.match(
    /\b(\d{1,2})\s+(januari|jan|februari|feb|maret|mar|april|apr|mei|may|juni|jun|juli|jul|agustus|agu|ags|september|sep|oktober|okt|november|nov|desember|des)\b(?:\s+(\d{4}))?/
  );
  if (monthDay) {
    const day = Number(monthDay[1]);
    const month = MONTH_NAMES[monthDay[2]];
    let year = monthDay[3] ? Number(monthDay[3]) : Number(base.slice(0, 4));
    let result = validISO(year, month, day);
    if (result && !monthDay[3] && result < base) {
      year += 1;
      result = validISO(year, month, day);
    }
    if (result) return result;
  }

  const named = findDayName(lower);
  const saysNextWeek = /\b(minggu|pekan)\s+depan\b/.test(lower);
  const namedSaysNextWeek =
    named &&
    /\b(depan|minggu depan|pekan depan)\b/.test(lower.slice(named.index, named.index + 24));

  // "hari minggu depan" = hari Minggu pada minggu berikutnya (bukan +7 hari).
  const hariDepan = lower.match(
    /\bhari\s+(minggu|senin|selasa|rabu|kamis|jumat|jum'at|sabtu)\s+depan\b/
  );
  if (hariDepan) return dayInNextWeek(base, DAY_NAMES[hariDepan[1]]);

  // 3) "senin depan" / "minggu depan" (tanpa nama hari = 7 hari dari sekarang).
  if (saysNextWeek) {
    // "minggu depan senin" / "minggu depan hari senin" → Senin minggu depan.
    const afterWeek = lower.replace(/\b(minggu|pekan)\s+depan\b/, ' ');
    const dayAfterWeek = findDayName(afterWeek);
    if (dayAfterWeek) return dayInNextWeek(base, dayAfterWeek.day);
    return addDaysISO(base, 7);
  }
  if (named && namedSaysNextWeek) return dayInNextWeek(base, named.day);

  // 4) Relatif sederhana.
  if (/\b(lusa)\b/.test(lower)) return addDaysISO(base, 2);
  if (/\b(besok|esok)\b/.test(lower)) return addDaysISO(base, 1);
  if (/\b(hari ini|malam ini|nanti|sekarang|tonight|hari minggu ini)\b/.test(lower)) {
    return base;
  }

  // 5) "akhir pekan" / "weekend" → Sabtu terdekat.
  if (/\b(akhir pekan|weekend)\b/.test(lower)) {
    const dow = dayOfWeek(base);
    const daysToSaturday = (6 - dow + 7) % 7;
    return addDaysISO(base, daysToSaturday);
  }

  // 6) "tanggal 14" / "tgl 14".
  const tanggal = lower.match(/\b(?:tanggal|tgl)\s+(\d{1,2})\b/);
  if (tanggal) {
    const day = Number(tanggal[1]);
    const [year, month] = base.split('-').map(Number);
    let result = validISO(year, month, day);
    if (result && result < base) {
      const nextMonth = month === 12 ? 1 : month + 1;
      const nextYear = month === 12 ? year + 1 : year;
      result = validISO(nextYear, nextMonth, day);
    }
    if (result) return result;
  }

  // 7) "10/11" atau "10-11-2026".
  const numeric = lower.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/);
  if (numeric) {
    const day = Number(numeric[1]);
    const month = Number(numeric[2]);
    let year = numeric[3]
      ? numeric[3].length === 2
        ? 2000 + Number(numeric[3])
        : Number(numeric[3])
      : Number(base.slice(0, 4));

    let result = validISO(year, month, day);
    if (result && !numeric[3] && result < base) {
      year += 1;
      result = validISO(year, month, day);
    }
    if (result) return result;
  }

  // 8) Nama hari saja → kemunculan berikutnya (hari ini boleh).
  if (named) {
    const diff = (named.day - dayOfWeek(base) + 7) % 7;
    return addDaysISO(base, diff);
  }

  return null;
}

/** Format tanggal ramah: "Jumat, 6 November 2026". */
export function formatDateID(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(toUtc(iso));
  } catch {
    return iso;
  }
}
