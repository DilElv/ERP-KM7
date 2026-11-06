/**
 * Logika Pewarnaan Kalender Slot Lapangan KM7 Minisoccer
 * 
 * Aturan Bisnis:
 * - WHITE: Slot Tersedia (Available)
 * - BLACK: Ditutup / Maintenance / Libur (Admin Manual Block)
 * - BLUE:  Terisi / Booked pada JAM GANJIL (misal: 07:00, 09:00, 11:00, 19:00, dll)
 * - RED:   Terisi / Booked pada JAM GENAP  (misal: 08:00, 10:00, 12:00, 20:00, dll)
 */

import type { SlotStatus } from '@/lib/types';

export type { SlotStatus };
export type SlotColorCode = 'WHITE' | 'BLACK' | 'BLUE' | 'RED';

export interface SlotColorPresentation {
  colorCode: SlotColorCode;
  tailwindClass: string;
  badgeLabel: string;
  isClickableForBooking: boolean;
  isOverrideableByAdmin: boolean;
}

export function calculateSlotPresentation(
  status: SlotStatus,
  hour: number
): SlotColorPresentation {
  if (status === 'BLOCKED') {
    return {
      colorCode: 'BLACK',
      tailwindClass: 'bg-zinc-950 text-zinc-400 border border-zinc-800 shadow-inner',
      badgeLabel: 'Tutup / Maintenance',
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
  } else {
    return {
      colorCode: 'RED',
      tailwindClass: 'bg-rose-600 hover:bg-rose-700 text-white font-medium border border-rose-500 shadow-md',
      badgeLabel: `Booked (Jam Genap: ${String(hour).padStart(2, '0')}:00)`,
      isClickableForBooking: false,
      isOverrideableByAdmin: true,
    };
  }
}

export function determineSlotColor(
  status: SlotStatus,
  hour: number
) {
  const pres = calculateSlotPresentation(status, hour);
  return {
    colorKey: pres.colorCode,
    bgClass: pres.tailwindClass,
    label: pres.badgeLabel,
    colorCode: pres.colorCode,
  };
}
