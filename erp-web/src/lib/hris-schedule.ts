/**
 * Aturan penjadwalan otomatis karyawan KM7.
 *
 * File ini murni (tanpa akses database) supaya bisa dipakai di server maupun
 * komponen admin. Jadwal dibuat per bulan dan dirotasi antar karyawan agar
 * tidak semua orang libur pada hari yang sama.
 */

export type ScheduleRole = 'SECURITY' | 'LAPANGAN';

export interface ShiftPatternItem {
  startTime: string;
  endTime: string;
  label: 'Pagi' | 'Siang' | 'Sore' | 'Malam';
}

export interface MonthlyShiftRow {
  date: string;
  startTime: string;
  endTime: string;
  notes?: string | null;
}

export interface MonthlyEmployeeSchedule {
  id: string;
  nama: string;
  posisi: string;
  phone: string;
  status: 'ACTIVE' | 'INACTIVE';
  label: 'Security' | 'Petugas Lapangan';
  shifts: MonthlyShiftRow[];
}

/** Petugas lapangan: Pagi 1x, Siang 1x, Sore 3x, lalu libur. */
const FIELD_PATTERN: Array<ShiftPatternItem | null> = [
  { startTime: '06:00', endTime: '14:00', label: 'Pagi' },
  { startTime: '12:00', endTime: '20:00', label: 'Siang' },
  { startTime: '15:00', endTime: '23:00', label: 'Sore' },
  { startTime: '15:00', endTime: '23:00', label: 'Sore' },
  { startTime: '15:00', endTime: '23:00', label: 'Sore' },
  null,
];

/**
 * Security: Pagi, Siang, Malam, lalu libur satu hari.
 * Malam 22:00–06:00 berakhir pada pagi hari berikutnya, sehingga hari
 * setelahnya dipakai untuk istirahat sebelum kembali masuk pukul 06:00.
 */
const SECURITY_PATTERN: Array<ShiftPatternItem | null> = [
  { startTime: '06:00', endTime: '14:00', label: 'Pagi' },
  { startTime: '14:00', endTime: '22:00', label: 'Siang' },
  { startTime: '22:00', endTime: '06:00', label: 'Malam' },
  null,
];

export function scheduleRoleForPosition(position: string): ScheduleRole | null {
  const value = position.toLowerCase();
  if (/security|satpam|keamanan/.test(value)) return 'SECURITY';
  if (/lapangan|operator|field/.test(value)) return 'LAPANGAN';
  return null;
}

export function roleLabel(role: ScheduleRole): 'Security' | 'Petugas Lapangan' {
  return role === 'SECURITY' ? 'Security' : 'Petugas Lapangan';
}

export function patternForRole(role: ScheduleRole): Array<ShiftPatternItem | null> {
  return role === 'SECURITY' ? SECURITY_PATTERN : FIELD_PATTERN;
}

/** Jumlah hari dalam bulan `YYYY-MM`. */
export function daysInMonth(month: string): number {
  const [year, monthNumber] = month.split('-').map(Number);
  return new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
}

/** Tanggal `YYYY-MM-DD` untuk hari ke-`day` dalam bulan. */
export function dateInMonth(month: string, day: number): string {
  return `${month}-${String(day).padStart(2, '0')}`;
}

/** Shift malam melewati tengah malam (mis. 22:00–06:00). */
export function isOvernightShift(startTime: string, endTime: string): boolean {
  return endTime < startTime;
}

export function shiftCode(item: ShiftPatternItem | null): string {
  if (!item) return 'L';
  if (item.label === 'Pagi') return 'P';
  if (item.label === 'Siang') return 'S';
  if (item.label === 'Sore') return 'So';
  return 'M';
}

/** Warna badge singkat pada tabel jadwal bulanan. */
export function shiftColorClass(code: string): string {
  switch (code) {
    case 'P':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'S':
      return 'bg-sky-100 text-sky-800 border-sky-200';
    case 'So':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    case 'M':
      return 'bg-indigo-100 text-indigo-800 border-indigo-200';
    default:
      return 'bg-slate-100 text-slate-500 border-slate-200';
  }
}
