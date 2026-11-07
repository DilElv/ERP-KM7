/**
 * Logika Pewarnaan Kalender Slot Lapangan KM7 Minisoccer
 *
 * Aturan Bisnis:
 * - WHITE : Slot tersedia (Available).
 * - BLACK : Libur / tidak ada kegiatan sepanjang hari. BUKAN untuk blokir
 *           manual per jam.
 * - AMBER : Blokir manual pada jam ganjil (mis. 07:00, 09:00, 19:00).
 * - ORANGE: Blokir manual pada jam genap (mis. 08:00, 10:00, 20:00).
 * - BLUE  : Terisi / booked pada jam ganjil.
 * - RED   : Terisi / booked pada jam genap.
 *
 * Warna blokir manual mengikuti aturan jam ganjil/genap agar konsisten,
 * sedangkan hitam hanya dipakai bila satu lapangan tutup penuh sehari.
 */

import type { SlotStatus } from '@/lib/types';

export type { SlotStatus };
export type SlotColorCode = 'WHITE' | 'BLACK' | 'AMBER' | 'ORANGE' | 'BLUE' | 'RED';

export interface SlotColorPresentation {
  colorCode: SlotColorCode;
  tailwindClass: string;
  badgeLabel: string;
  isClickableForBooking: boolean;
  isOverrideableByAdmin: boolean;
}

export function calculateSlotPresentation(
  status: SlotStatus,
  hour: number,
  closedAllDay = false
): SlotColorPresentation {
  if (closedAllDay) {
    return {
      colorCode: 'BLACK',
      tailwindClass: 'bg-zinc-950 text-zinc-300 border border-zinc-800 shadow-inner',
      badgeLabel: 'Libur / Tidak Ada Kegiatan',
      isClickableForBooking: false,
      isOverrideableByAdmin: true,
    };
  }

  if (status === 'BLOCKED') {
    const isOddHour = hour % 2 !== 0;
    return {
      colorCode: isOddHour ? 'AMBER' : 'ORANGE',
      tailwindClass: isOddHour
        ? 'bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200 shadow-sm'
        : 'bg-orange-100 text-orange-900 border border-orange-300 hover:bg-orange-200 shadow-sm',
      badgeLabel: `Diblokir (Jam ${isOddHour ? 'Ganjil' : 'Genap'})`,
      isClickableForBooking: false,
      isOverrideableByAdmin: true,
    };
  }

  if (status === 'AVAILABLE') {
    return {
      colorCode: 'WHITE',
      tailwindClass: 'bg-white text-zinc-900 border border-zinc-200 hover:bg-zinc-100 hover:border-zinc-400 shadow-sm transition-all',
      badgeLabel: 'Tersedia',
      isClickableForBooking: true,
      isOverrideableByAdmin: true,
    };
  }

  // Jika status === 'BOOKED', bedakan Jam Ganjil vs Jam Genap
  const isOddHour = hour % 2 !== 0;

  if (isOddHour) {
    return {
      colorCode: 'BLUE',
      tailwindClass: 'bg-blue-600 hover:bg-blue-700 text-white font-medium border border-blue-500 shadow-md',
      badgeLabel: `Booked (Jam Ganjil: ${String(hour).padStart(2, '0')}:00)`,
      isClickableForBooking: false,
      isOverrideableByAdmin: true,
    };
  }

  return {
    colorCode: 'RED',
    tailwindClass: 'bg-rose-600 hover:bg-rose-700 text-white font-medium border border-rose-500 shadow-md',
    badgeLabel: `Booked (Jam Genap: ${String(hour).padStart(2, '0')}:00)`,
    isClickableForBooking: false,
    isOverrideableByAdmin: true,
  };
}

export function determineSlotColor(
  status: SlotStatus,
  hour: number,
  closedAllDay = false
) {
  const pres = calculateSlotPresentation(status, hour, closedAllDay);
  return {
    colorKey: pres.colorCode,
    bgClass: pres.tailwindClass,
    label: pres.badgeLabel,
    colorCode: pres.colorCode,
  };
}
