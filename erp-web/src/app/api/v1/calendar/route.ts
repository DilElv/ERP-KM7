import { NextResponse } from 'next/server';
import { determineSlotColor } from '@/modules/calendar/color-logic';
import { pricingService } from '@/modules/pricing/pricing';
import { requireAdminAccess, getActor, clientIp } from '@/lib/auth';
import { FIELDS, OPENING_HOUR, CLOSING_HOUR } from '@/lib/mock-data';
import { getScheduleForFieldDate, removeSlot, upsertSlot } from '@/lib/repo/schedule.repo';
import { releaseExpiredHolds } from '@/lib/repo/booking.repo';
import { recordAudit } from '@/lib/repo/audit.repo';
import { getHolidayDateSet } from '@/lib/repo/holiday.repo';
import { todayISO } from '@/lib/date';
import type { FieldName } from '@/lib/types';

async function generateSlots(field: FieldName, date: string) {
  const holidays = await getHolidayDateSet();
  const stored = await getScheduleForFieldDate(field, date);
  const byHour = new Map(stored.map((s) => [s.hour, s]));

  const slots = [];
  for (let hour = OPENING_HOUR; hour < CLOSING_HOUR; hour++) {
    const row = byHour.get(hour);
    const status = row?.status ?? 'AVAILABLE';
    const colorData = determineSlotColor(status, hour);

    slots.push({
      hour,
      timeSlot: `${String(hour).padStart(2, '0')}:00 - ${String(hour + 1).padStart(2, '0')}:00`,
      status,
      isOddHour: hour % 2 !== 0,
      color: colorData.colorCode,
      colorLabel: colorData.label,
      bookedBy: row?.bookedBy,
      price: row?.price ?? pricingService.hourlyRate(date, hour, holidays),
    });
  }
  return slots;
}

/**
 * GET /api/v1/calendar?date=YYYY-MM-DD
 * Status slot Lapangan A & B beserta warna yang sudah dikalkulasi.
 *
 * Admin-only: respons memuat nama pemesan (`bookedBy`), jadi tidak boleh
 * dapat diakses publik (PRD v2 §2 & §11.64).
 */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const date = searchParams.get('date') || todayISO();

  // Slot yang hold-nya kedaluwarsa tampil kembali sebagai AVAILABLE.
  await releaseExpiredHolds();

  return NextResponse.json({
    success: true,
    date,
    lapanganA: { name: FIELDS.A.label, size: FIELDS.A.size, specs: FIELDS.A.specs, slots: await generateSlots('A', date) },
    lapanganB: { name: FIELDS.B.label, size: FIELDS.B.size, specs: FIELDS.B.specs, slots: await generateSlots('B', date) },
  });
}

/**
 * POST /api/v1/calendar
 * Endpoint admin: blokir manual atau buka kembali slot (maintenance / libur).
 * Body: { field, date, hour, action: 'BLOCK' | 'UNBLOCK', reason? }
 */
export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const body = await req.json();
  const { field, date, hour, action, reason } = body as {
    field?: FieldName;
    date?: string;
    hour?: number;
    action?: 'BLOCK' | 'UNBLOCK';
    reason?: string;
  };

  if (!field || !date || hour === undefined) {
    return NextResponse.json({ success: false, message: 'field, date, dan hour wajib diisi.' }, { status: 400 });
  }

  if (action === 'BLOCK') {
    await upsertSlot({ field, date, hour: Number(hour), status: 'BLOCKED', bookedBy: reason || 'Maintenance Lapangan' });

    const actor = await getActor(req);
    await recordAudit({
      action: 'SLOT_BLOCK',
      entity: 'field_schedule',
      entityId: `${field}-${date}-${hour}`,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { field, date, hour, reason: reason ?? 'Maintenance Lapangan' },
    });

    return NextResponse.json({
      success: true,
      message: `Slot jam ${hour}:00 Lapangan ${field} berhasil DITUTUP/DIBLOKIR.`,
    });
  }

  await removeSlot(field, date, Number(hour));

  const actor = await getActor(req);
  await recordAudit({
    action: 'SLOT_UNBLOCK',
    entity: 'field_schedule',
    entityId: `${field}-${date}-${hour}`,
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    ip: clientIp(req),
    metadata: { field, date, hour },
  });

  return NextResponse.json({
    success: true,
    message: `Slot jam ${hour}:00 Lapangan ${field} berhasil DIBUKA KEMBALI.`,
  });
}
