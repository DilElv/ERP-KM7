/**
 * Util tanggal untuk zona waktu operasional KM7 (Asia/Jakarta / WIB).
 *
 * Penting: `new Date().toISOString().slice(0,10)` memakai UTC, sehingga antara
 * 00:00–06:59 WIB akan menghasilkan tanggal H-1. Untuk operasional arena yang
 * memakai WIB, selalu pakai `todayISO()` di bawah ini.
 */

const JAKARTA = 'Asia/Jakarta';

/** Tanggal kalender hari ini menurut WIB, format `YYYY-MM-DD`. */
export function todayISO(): string {
  // `en-CA` menghasilkan format YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: JAKARTA }).format(new Date());
}

/** Tanggal `YYYY-MM-DD` beberapa hari dari hari ini menurut WIB. */
export function wibDateOffset(days: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: JAKARTA }).format(
    new Date(Date.now() + days * 86_400_000)
  );
}

/** Jam & menit (0-23, 0-59) saat ini menurut WIB. */
export function nowWibHourMinute(date: Date = new Date()): { hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: JAKARTA,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
  const [hour, minute] = parts.split(':').map(Number);
  return { hour, minute };
}

/** Jam:menit WIB saat ini, format `HH:MM`. */
export function nowWibClock(date: Date = new Date()): string {
  const { hour, minute } = nowWibHourMinute(date);
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}
