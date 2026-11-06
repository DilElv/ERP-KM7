/**
 * Repositori Jadwal Lapangan (tabel `field_schedules`).
 *
 * Ini "pintu" tunggal ke data jadwal slot. Semua service/route server
 * (booking, kalender, analitik) memakai fungsi di sini, bukan lagi
 * `@/lib/store` (mock in-memory).
 */

import { prisma } from '@/lib/prisma';
import type { FieldName, SlotStatus } from '@/lib/types';

/** Satu slot jadwal dalam bentuk yang dipakai aplikasi. */
export interface ScheduleSlot {
  field: FieldName;
  date: string; // YYYY-MM-DD
  hour: number;
  status: SlotStatus;
  bookedBy?: string;
  price?: number;
}

/* Helper tanggal: kolomnya `@db.Date`, jadi pakai tengah malam UTC. */
const toDbDate = (dateStr: string) => new Date(`${dateStr}T00:00:00.000Z`);
const fromDbDate = (d: Date) => d.toISOString().slice(0, 10);

type RawRow = {
  hour: number;
  status: string;
  bookedBy: string | null;
  price: number | null;
  date: Date;
  field: { code: string };
};

const mapRow = (r: RawRow): ScheduleSlot => ({
  field: (r.field.code === 'B' ? 'B' : 'A') as FieldName,
  date: fromDbDate(r.date),
  hour: r.hour,
  status: r.status as SlotStatus,
  bookedBy: r.bookedBy ?? undefined,
  price: r.price ?? undefined,
});

const include = { field: { select: { code: true } } } as const;

/** Semua slot yang punya status khusus (BOOKED/BLOCKED) pada satu tanggal. */
export async function getScheduleByDate(date: string): Promise<ScheduleSlot[]> {
  const rows = await prisma.fieldSchedule.findMany({
    where: { date: toDbDate(date) },
    include,
  });
  return rows.map(mapRow);
}

/** Semua slot sebuah lapangan pada tanggal tertentu. */
export async function getScheduleForFieldDate(
  field: FieldName,
  date: string
): Promise<ScheduleSlot[]> {
  const rows = await prisma.fieldSchedule.findMany({
    where: { date: toDbDate(date), field: { code: field } },
    include,
  });
  return rows.map(mapRow);
}

/** Slot berstatus BOOKED pada satu tanggal (dipakai analitik). */
export async function getBookedSlotsByDate(date: string): Promise<ScheduleSlot[]> {
  const rows = await prisma.fieldSchedule.findMany({
    where: { date: toDbDate(date), status: 'BOOKED' },
    include,
  });
  return rows.map(mapRow);
}

/** Slot berstatus BOOKED dalam rentang tanggal (dipakai ekspor). */
export async function getBookedSlotsInRange(
  startDate: string,
  endDate: string
): Promise<ScheduleSlot[]> {
  const rows = await prisma.fieldSchedule.findMany({
    where: { status: 'BOOKED', date: { gte: toDbDate(startDate), lte: toDbDate(endDate) } },
    include,
    orderBy: [{ date: 'asc' }, { hour: 'asc' }],
  });
  return rows.map(mapRow);
}

/** Satu slot spesifik (atau undefined bila belum ada barisnya). */
export async function getSlot(
  field: FieldName,
  date: string,
  hour: number
): Promise<ScheduleSlot | undefined> {
  const row = await prisma.fieldSchedule.findFirst({
    where: { date: toDbDate(date), hour, field: { code: field } },
    include,
  });
  return row ? mapRow(row) : undefined;
}

/** Tambah / perbarui satu slot jadwal. */
export async function upsertSlot(slot: ScheduleSlot): Promise<ScheduleSlot> {
  const field = await prisma.field.findUnique({
    where: { code: slot.field },
    select: { id: true },
  });
  if (!field) throw new Error(`Lapangan ${slot.field} tidak ditemukan di database.`);

  const date = toDbDate(slot.date);
  const data = {
    status: slot.status,
    bookedBy: slot.bookedBy ?? null,
    price: slot.price ?? null,
    blockReason: slot.status === 'BLOCKED' ? slot.bookedBy ?? 'Maintenance Lapangan' : null,
  };

  const existing = await prisma.fieldSchedule.findFirst({
    where: { fieldId: field.id, date, hour: slot.hour },
    select: { id: true },
  });

  const saved = existing
    ? await prisma.fieldSchedule.update({ where: { id: existing.id }, data, include })
    : await prisma.fieldSchedule.create({
        data: { fieldId: field.id, date, hour: slot.hour, ...data },
        include,
      });

  return mapRow(saved);
}

/** Hapus slot (kembali dianggap AVAILABLE). */
export async function removeSlot(field: FieldName, date: string, hour: number): Promise<void> {
  const existing = await prisma.fieldSchedule.findFirst({
    where: { date: toDbDate(date), hour, field: { code: field } },
    select: { id: true },
  });
  if (existing) await prisma.fieldSchedule.delete({ where: { id: existing.id } });
}
