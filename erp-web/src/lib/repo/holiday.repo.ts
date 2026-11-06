/**
 * Repositori Hari Libur (tabel `holidays`) — PRD v2 §3.
 *
 * Hari libur memakai tarif WEEKEND_HOLIDAY. Data di DB menggantikan daftar
 * statis bila sudah diisi admin.
 */

import { prisma } from '@/lib/prisma';
import { HOLIDAY_DATES } from '@/lib/mock-data';

export interface HolidayRow {
  id: string;
  date: string;
  name: string;
}

const fromDbDate = (d: Date) => d.toISOString().slice(0, 10);
const toDbDate = (dateStr: string) => new Date(`${dateStr}T00:00:00.000Z`);

export async function listHolidays(): Promise<HolidayRow[]> {
  const rows = await prisma.holiday.findMany({ orderBy: { date: 'asc' } });
  return rows.map((h) => ({ id: h.id, date: fromDbDate(h.date), name: h.name }));
}

/** Set tanggal libur untuk kalkulasi harga (fallback ke daftar statis). */
export async function getHolidayDateSet(): Promise<Set<string>> {
  try {
    const rows = await prisma.holiday.findMany({ select: { date: true } });
    if (rows.length === 0) return HOLIDAY_DATES;
    return new Set(rows.map((r) => fromDbDate(r.date)));
  } catch {
    return HOLIDAY_DATES;
  }
}

export async function addHoliday(date: string, name: string): Promise<HolidayRow> {
  const created = await prisma.holiday.upsert({
    where: { date: toDbDate(date) },
    update: { name },
    create: { date: toDbDate(date), name },
  });
  return { id: created.id, date: fromDbDate(created.date), name: created.name };
}

export async function deleteHoliday(id: string): Promise<boolean> {
  const res = await prisma.holiday.deleteMany({ where: { id } });
  return res.count > 0;
}
