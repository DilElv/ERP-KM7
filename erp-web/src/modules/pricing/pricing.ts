/**
 * Mesin Harga KM7 (KM7 Rate Card) — SATU-SATUNYA sumber kalkulasi tarif sewa.
 *
 * Mengacu pada PRD §3 "Dynamic Pricing Matrix Rules". Seluruh kalkulasi harga
 * di sistem (Web, ERP, WhatsApp AI) WAJIB memakai modul ini (Rule #1).
 *
 * Catatan satuan:
 *  - Rate card dinyatakan PER 2 JAM.
 *  - Customer boleh booking per jam → tarif per jam = harga per 2 jam ÷ 2 (pro-rata).
 */

import { HOLIDAY_DATES } from '../../lib/mock-data';
import type { DayType, PricingRule } from '../../lib/types';

/** Rate card dinyatakan per 2 jam. */
export const PRICE_UNIT_HOURS = 2;

/** Tabel harga resmi KM7 (harga per 2 jam). */
export const PRICING_RULES: PricingRule[] = [
  // Senin — "I Like Monday"
  { dayType: 'MONDAY', startHour: 6, endHour: 16, pricePer2Hours: 640_000 },
  { dayType: 'MONDAY', startHour: 16, endHour: 22, pricePer2Hours: 1_560_000 },
  { dayType: 'MONDAY', startHour: 22, endHour: 24, pricePer2Hours: 1_560_000 },

  // Selasa - Jumat
  { dayType: 'WEEKDAY', startHour: 6, endHour: 16, pricePer2Hours: 640_000 },
  { dayType: 'WEEKDAY', startHour: 16, endHour: 22, pricePer2Hours: 1_760_000 },
  { dayType: 'WEEKDAY', startHour: 22, endHour: 24, pricePer2Hours: 1_440_000 },

  // Sabtu - Minggu & Libur Nasional
  { dayType: 'WEEKEND_HOLIDAY', startHour: 6, endHour: 10, pricePer2Hours: 1_650_000 },
  { dayType: 'WEEKEND_HOLIDAY', startHour: 10, endHour: 16, pricePer2Hours: 1_350_000 },
  { dayType: 'WEEKEND_HOLIDAY', startHour: 16, endHour: 22, pricePer2Hours: 1_760_000 },
  { dayType: 'WEEKEND_HOLIDAY', startHour: 22, endHour: 24, pricePer2Hours: 1_760_000 },
];

/** Apakah tanggal (YYYY-MM-DD) termasuk hari libur nasional. */
export function isHoliday(dateStr: string, holidays: Set<string> = HOLIDAY_DATES): boolean {
  return holidays.has(dateStr);
}

/** Tentukan tipe hari: MONDAY / WEEKDAY / WEEKEND_HOLIDAY. */
export function getDayType(dateStr: string, holidays: Set<string> = HOLIDAY_DATES): DayType {
  if (isHoliday(dateStr, holidays)) return 'WEEKEND_HOLIDAY';

  const day = new Date(`${dateStr}T00:00:00`).getDay(); // 0=Minggu, 1=Senin, ... 6=Sabtu
  if (day === 1) return 'MONDAY';
  if (day === 0 || day === 6) return 'WEEKEND_HOLIDAY';
  return 'WEEKDAY';
}

/** Ambil aturan band yang berlaku untuk sebuah jam. */
export function getBandRule(dayType: DayType, hour: number): PricingRule | undefined {
  return PRICING_RULES.find((r) => r.dayType === dayType && hour >= r.startHour && hour < r.endHour);
}

/** Harga resmi per 2 jam untuk jam tertentu pada tanggal tertentu. */
export function ratePer2Hours(dateStr: string, hour: number, holidays?: Set<string>): number {
  const rule = getBandRule(getDayType(dateStr, holidays), hour);
  return rule ? rule.pricePer2Hours : 0;
}

/** Tarif per jam (pro-rata dari harga per 2 jam). */
export function hourlyRate(dateStr: string, hour: number, holidays?: Set<string>): number {
  return ratePer2Hours(dateStr, hour, holidays) / PRICE_UNIT_HOURS;
}

export interface PriceLine {
  hour: number;
  ratePer2Hours: number;
  hourlyRate: number;
}

export interface PriceBreakdown {
  dayType: DayType;
  hours: PriceLine[];
  total: number;
}

/** Rincian harga untuk sederet jam pada tanggal tertentu. */
export function getPriceBreakdown(dateStr: string, hours: number[], holidays?: Set<string>): PriceBreakdown {
  const dayType = getDayType(dateStr, holidays);
  const lines: PriceLine[] = hours.map((hour) => ({
    hour,
    ratePer2Hours: ratePer2Hours(dateStr, hour, holidays),
    hourlyRate: hourlyRate(dateStr, hour, holidays),
  }));
  const total = lines.reduce((acc, l) => acc + l.hourlyRate, 0);
  return { dayType, hours: lines, total };
}

/** Total biaya untuk sederet jam (dipakai booking & WhatsApp AI). */
export function calculateBookingTotal(dateStr: string, hours: number[], holidays?: Set<string>): number {
  return getPriceBreakdown(dateStr, hours, holidays).total;
}

export const pricingService = {
  isHoliday,
  getDayType,
  getBandRule,
  ratePer2Hours,
  hourlyRate,
  getPriceBreakdown,
  calculateBookingTotal,
};
