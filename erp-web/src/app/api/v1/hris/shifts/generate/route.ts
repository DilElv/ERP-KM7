import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { deleteShift, setShift } from '@/lib/repo/hris.repo';
import { recordAudit } from '@/lib/repo/audit.repo';
import {
  dateInMonth,
  daysInMonth,
  patternForRole,
  roleLabel,
  scheduleRoleForPosition,
  type ScheduleRole,
} from '@/lib/hris-schedule';

export const runtime = 'nodejs';

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * POST /api/v1/hris/shifts/generate
 * Body: { month: "YYYY-MM" }
 *
 * Membuat jadwal satu bulan untuk karyawan lapangan dan security.
 * - Lapangan : Pagi, Siang, Sore x3, Libur.
 * - Security : Pagi, Siang, Malam, Libur.
 * Rotasi tiap karyawan digeser agar tidak semua libur bersamaan.
 */
export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const body = await req.json().catch(() => ({}));
    const month = String(body.month ?? '');
    if (!MONTH_RE.test(month)) {
      return NextResponse.json(
        { success: false, message: 'Format bulan harus YYYY-MM.' },
        { status: 400 }
      );
    }

    const employees = await prisma.employee.findMany({
      where: { isActive: true },
      include: { user: { select: { fullName: true } } },
      orderBy: { createdAt: 'asc' },
    });

    const totalDays = daysInMonth(month);
    const roleCounters: Record<ScheduleRole, number> = { SECURITY: 0, LAPANGAN: 0 };
    let generated = 0;
    let offDays = 0;
    let skipped = 0;

    for (const employee of employees) {
      const role = scheduleRoleForPosition(employee.position);
      if (!role) {
        skipped += 1;
        continue;
      }

      const pattern = patternForRole(role);
      const offset = roleCounters[role] % pattern.length;
      roleCounters[role] += 1;

      for (let day = 1; day <= totalDays; day += 1) {
        const item = pattern[(day - 1 + offset) % pattern.length];
        const date = dateInMonth(month, day);

        if (!item) {
          try {
            await deleteShift(employee.id, date);
          } catch {
            // Shift yang sudah punya absensi dipertahankan sebagai jejak HRIS.
          }
          offDays += 1;
          continue;
        }

        await setShift(
          employee.id,
          date,
          item.startTime,
          item.endTime,
          `${item.label} · ${roleLabel(role)}`
        );
        generated += 1;
      }
    }

    const actor = await getActor(req);
    await recordAudit({
      action: 'SHIFT_GENERATE_MONTH',
      entity: 'employee_shift',
      entityId: month,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { month, generated, offDays, employees: employees.length, skipped },
    });

    return NextResponse.json({
      success: true,
      month,
      generated,
      offDays,
      employees: employees.length - skipped,
      skipped,
      message: `Jadwal ${month} dibuat: ${generated} shift kerja, ${offDays} hari libur, ${skipped} karyawan dilewati (posisi belum dikenali).`,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
