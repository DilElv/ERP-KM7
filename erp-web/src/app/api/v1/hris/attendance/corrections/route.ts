import { NextResponse } from 'next/server';
import { clientIp, getActor, requireAdminAccess } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/repo/audit.repo';

const STATUSES = new Set(['PRESENT', 'LATE', 'ABSENT']);

/**
 * Koreksi absensi berjenjang.
 * Admin mengajukan koreksi, admin lain (bila ada) menyetujui.
 */

async function enrich(
  rows: Array<{
    id: string;
    attendanceId: string;
    requestedClockInAt: Date | null;
    requestedClockOutAt: Date | null;
    requestedStatus: string | null;
    reason: string;
    status: string;
    requestedById: string | null;
    requestedByName: string | null;
    requestedAt: Date;
    reviewedByName: string | null;
    reviewedAt: Date | null;
    reviewNote: string | null;
  }>
) {
  const ids = Array.from(new Set(rows.map((row) => row.attendanceId)));
  const attendances = await prisma.attendance.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      attendanceDate: true,
      clockInAt: true,
      clockOutAt: true,
      status: true,
      employee: { select: { id: true, position: true, user: { select: { fullName: true } } } },
    },
  });
  const byId = new Map(attendances.map((row) => [row.id, row]));
  return rows.map((row) => {
    const attendance = byId.get(row.attendanceId);
    return {
      ...row,
      requestedClockInAt: row.requestedClockInAt?.toISOString() ?? null,
      requestedClockOutAt: row.requestedClockOutAt?.toISOString() ?? null,
      requestedAt: row.requestedAt.toISOString(),
      reviewedAt: row.reviewedAt?.toISOString() ?? null,
      attendanceDate: attendance?.attendanceDate.toISOString().slice(0, 10) ?? null,
      currentClockInAt: attendance?.clockInAt.toISOString() ?? null,
      currentClockOutAt: attendance?.clockOutAt?.toISOString() ?? null,
      currentStatus: attendance?.status ?? null,
      employeeName: attendance?.employee.user.fullName ?? '-',
      position: attendance?.employee.position ?? '-',
    };
  });
}

/** GET /api/v1/hris/attendance/corrections?status=PENDING */
export async function GET(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const status = (searchParams.get('status') ?? '').toUpperCase();
  try {
    const rows = await prisma.attendanceCorrection.findMany({
      where: status ? { status } : {},
      orderBy: { requestedAt: 'desc' },
      take: 200,
    });
    return NextResponse.json({ success: true, rows: await enrich(rows) });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

/** POST /api/v1/hris/attendance/corrections { attendanceId, clockInAt?, clockOutAt?, status?, reason } */
export async function POST(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const body = await req.json();
    const attendanceId = String(body?.attendanceId ?? '').trim();
    const reason = String(body?.reason ?? '').trim();
    const requestedStatus = body?.status ? String(body.status).toUpperCase() : undefined;
    if (!attendanceId || !reason) {
      return NextResponse.json({ success: false, message: 'Absensi dan alasan koreksi wajib diisi.' }, { status: 400 });
    }
    if (requestedStatus && !STATUSES.has(requestedStatus)) {
      return NextResponse.json({ success: false, message: 'Status absensi tidak valid.' }, { status: 400 });
    }
    const attendance = await prisma.attendance.findUnique({ where: { id: attendanceId } });
    if (!attendance) return NextResponse.json({ success: false, message: 'Absensi tidak ditemukan.' }, { status: 404 });

    const parseDate = (value: unknown) => {
      if (!value) return null;
      const date = new Date(String(value));
      return Number.isNaN(date.getTime()) ? null : date;
    };
    const requestedClockInAt = parseDate(body?.clockInAt);
    const requestedClockOutAt = parseDate(body?.clockOutAt);
    if (!requestedClockInAt && !requestedClockOutAt && !requestedStatus) {
      return NextResponse.json({ success: false, message: 'Isi minimal satu perubahan (jam masuk/keluar/status).' }, { status: 400 });
    }
    if (requestedClockOutAt && !requestedClockInAt && !attendance.clockInAt) {
      return NextResponse.json({ success: false, message: 'Isi jam masuk terlebih dahulu.' }, { status: 400 });
    }

    const existing = await prisma.attendanceCorrection.findFirst({
      where: { attendanceId, status: 'PENDING' },
    });
    if (existing) {
      return NextResponse.json({ success: false, message: 'Sudah ada pengajuan koreksi PENDING untuk absensi ini.' }, { status: 409 });
    }

    const actor = await getActor(req);
    const row = await prisma.attendanceCorrection.create({
      data: {
        attendanceId,
        requestedClockInAt,
        requestedClockOutAt,
        requestedStatus,
        reason: reason.slice(0, 500),
        requestedById: actor.id,
        requestedByName: actor.name,
      },
    });

    await recordAudit({
      action: 'ATTENDANCE_CORRECTION_CREATE',
      entity: 'attendance_correction',
      entityId: row.id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { attendanceId, reason },
    });

    return NextResponse.json({ success: true, row, message: 'Pengajuan koreksi absensi dibuat.' }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

/** PATCH /api/v1/hris/attendance/corrections { id, action: APPROVE|REJECT, note? } */
export async function PATCH(req: Request) {
  const denied = await requireAdminAccess(req);
  if (denied) return denied;

  try {
    const body = await req.json();
    const id = String(body?.id ?? '').trim();
    const action = String(body?.action ?? '').toUpperCase();
    const note = String(body?.note ?? '').trim().slice(0, 500);
    if (!id || !['APPROVE', 'REJECT'].includes(action)) {
      return NextResponse.json({ success: false, message: 'Aksi koreksi tidak valid.' }, { status: 400 });
    }

    const request = await prisma.attendanceCorrection.findUnique({ where: { id } });
    if (!request) return NextResponse.json({ success: false, message: 'Pengajuan tidak ditemukan.' }, { status: 404 });
    if (request.status !== 'PENDING') {
      return NextResponse.json({ success: false, message: 'Pengajuan sudah diproses.' }, { status: 409 });
    }

    const actor = await getActor(req);
    if (action === 'REJECT') {
      const row = await prisma.attendanceCorrection.update({
        where: { id },
        data: {
          status: 'REJECTED',
          reviewedById: actor.id,
          reviewedByName: actor.name,
          reviewedAt: new Date(),
          reviewNote: note || null,
        },
      });
      await recordAudit({
        action: 'ATTENDANCE_CORRECTION_REJECTED',
        entity: 'attendance_correction',
        entityId: id,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        ip: clientIp(req),
        metadata: { note },
      });
      return NextResponse.json({ success: true, row, message: 'Koreksi absensi ditolak.' });
    }

    // Pemisahan tugas bila ada admin lain.
    if (request.requestedById && request.requestedById === actor.id) {
      const others = await prisma.user.count({
        where: { role: 'ADMIN', isActive: true, id: { not: actor.id } },
      });
      if (others > 0) {
        return NextResponse.json(
          { success: false, message: 'Koreksi harus disetujui admin lain (pemisahan tugas).' },
          { status: 403 }
        );
      }
    }

    await prisma.$transaction([
      prisma.attendance.update({
        where: { id: request.attendanceId },
        data: {
          ...(request.requestedClockInAt ? { clockInAt: request.requestedClockInAt } : {}),
          ...(request.requestedClockOutAt ? { clockOutAt: request.requestedClockOutAt } : {}),
          ...(request.requestedStatus
            ? { status: request.requestedStatus as 'PRESENT' | 'LATE' | 'ABSENT' }
            : {}),
        },
      }),
      prisma.attendanceCorrection.update({
        where: { id },
        data: {
          status: 'APPROVED',
          reviewedById: actor.id,
          reviewedByName: actor.name,
          reviewedAt: new Date(),
          reviewNote: note || null,
        },
      }),
    ]);

    await recordAudit({
      action: 'ATTENDANCE_CORRECTION_APPROVED',
      entity: 'attendance_correction',
      entityId: id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      ip: clientIp(req),
      metadata: { attendanceId: request.attendanceId, note },
    });

    return NextResponse.json({ success: true, message: 'Koreksi absensi disetujui dan diterapkan.' });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
