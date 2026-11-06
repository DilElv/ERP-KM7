/**
 * Pemeriksaan cepat (tanpa framework tes) untuk perbaikan tanggal WIB + validasi booking.
 *
 * Jalankan:
 *   npx tsx scripts/check-booking-validation.ts
 *
 * Keluar dengan kode 1 bila ada kasus yang gagal, sehingga bisa dipakai di CI.
 */

import { todayISO } from '../src/lib/date';
import { isValidPhone, normalizePhone } from '../src/lib/phone';
import { validateBookingRequest } from '../src/lib/validation/booking';

let pass = 0;
let fail = 0;

function check(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) {
    pass++;
    console.log(`  OK    ${label}`);
  } else {
    fail++;
    console.log(`  GAGAL ${label}`);
    console.log(`        diharapkan : ${JSON.stringify(expected)}`);
    console.log(`        didapat    : ${JSON.stringify(actual)}`);
  }
}

/** Cara BARU (yang dipakai sekarang): tanggal menurut WIB. */
const wibDay = (iso: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date(iso));

/** Cara LAMA (yang diperbaiki): memotong string UTC apa adanya. */
const utcDay = (iso: string) => iso.slice(0, 10);

console.log('\n[1] Tanggal operasional harus ikut WIB, bukan UTC');
const instants: Array<[string, string, string]> = [
  // instan UTC              hasil WIB   hasil cara lama (UTC)
  ['2026-10-14T23:30:00Z', '2026-10-15', '2026-10-14'], // 06:30 WIB
  ['2026-10-14T17:00:00Z', '2026-10-15', '2026-10-14'], // 00:00 WIB
  ['2026-10-14T16:59:00Z', '2026-10-14', '2026-10-14'], // 23:59 WIB
  ['2026-10-14T00:00:00Z', '2026-10-14', '2026-10-14'], // 07:00 WIB
];
for (const [iso, wib, lama] of instants) {
  check(`WIB untuk ${iso}`, wibDay(iso), wib);
  check(`  (cara lama untuk ${iso})`, utcDay(iso), lama);
}
const meleset = instants.filter(([iso, wib]) => utcDay(iso) !== wib).length;
check('jumlah kasus yang MELESET dengan cara lama', meleset, 2);

check('todayISO() berformat YYYY-MM-DD', /^\d{4}-\d{2}-\d{2}$/.test(todayISO()), true);
check('todayISO() = WIB saat ini', todayISO(), wibDay(new Date().toISOString()));

console.log('\n[2] Normalisasi & validasi nomor HP');
check("normalizePhone('081234567890')", normalizePhone('081234567890'), '6281234567890');
check("normalizePhone('+62 812-3456-7890')", normalizePhone('+62 812-3456-7890'), '6281234567890');
check("normalizePhone('8123456789')", normalizePhone('8123456789'), '628123456789');
check("isValidPhone('081234567890')", isValidPhone('081234567890'), true);
check("isValidPhone('12345')", isValidPhone('12345'), false);
check("isValidPhone('abcdefghij')", isValidPhone('abcdefghij'), false);
check("isValidPhone('')", isValidPhone(''), false);

console.log('\n[3] Aturan validasi booking');
const base = {
  field: 'A',
  date: '2026-12-01',
  startHour: 19,
  endHour: 21,
  customerName: 'Serpong United',
  customerPhone: '081234567890',
};
const opts = { today: '2026-12-01', nowHour: 8 };

const valid = validateBookingRequest(base, opts);
check('booking wajar diterima', valid.ok, true);
if (valid.ok) {
  check('  nomor HP tersimpan ternormalisasi', valid.data.customerPhone, '6281234567890');
  check('  sumber default = WEB', valid.data.bookingSource, 'WEB');
}

function expectError(label: string, override: Record<string, unknown>, o = opts) {
  const r = validateBookingRequest({ ...base, ...override }, o);
  check(label, r.ok === false, true);
  if (!r.ok) console.log(`        → pesan: ${r.message}`);
}

expectError('lapangan "C" ditolak', { field: 'C' });
expectError('tanggal lampau ditolak', { date: '2026-11-30' });
expectError('tanggal tidak nyata (2026-02-30) ditolak', { date: '2026-02-30' });
expectError('format tanggal salah (01-12-2026) ditolak', { date: '01-12-2026' });
expectError('tanggal kosong ditolak', { date: '' });
expectError('jam selesai <= jam mulai ditolak', { startHour: 21, endHour: 21 });
expectError('jam di luar operasional ditolak', { startHour: 4, endHour: 6 });
expectError('jam selesai lewat tengah malam ditolak', { startHour: 22, endHour: 25 });
expectError('durasi > 6 jam ditolak', { startHour: 6, endHour: 24 });
expectError(
  'jam yang sudah lewat hari ini ditolak',
  { startHour: 8, endHour: 9 },
  { today: '2026-12-01', nowHour: 8 }
);
expectError('nama 1 huruf ditolak', { customerName: 'A' });
expectError('nomor HP ngawur ditolak', { customerPhone: '12345' });
expectError('email salah ditolak', { customerEmail: 'bukan-email' });

// Ini harus DITERIMA
const tomorrow = validateBookingRequest({ ...base, date: '2026-12-02' }, opts);
check('tanggal besok diterima', tomorrow.ok, true);

const todayLater = validateBookingRequest({ ...base, startHour: 10, endHour: 12 }, { today: '2026-12-01', nowHour: 8 });
check('jam yang belum lewat hari ini diterima', todayLater.ok, true);

const adminPast = validateBookingRequest(base, { ...opts, today: '2027-01-01', allowPast: true });
check('input admin boleh tanggal lampau (allowPast)', adminPast.ok, true);

console.log(`\n=== HASIL: ${pass} lolos, ${fail} gagal ===\n`);
process.exit(fail === 0 ? 0 : 1);
