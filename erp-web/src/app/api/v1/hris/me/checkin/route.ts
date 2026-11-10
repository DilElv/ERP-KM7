import { NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { clientIp } from '@/lib/auth';
import { getEmployeeByUserId } from '@/lib/repo/hris.repo';
import { recordAudit } from '@/lib/repo/audit.repo';
import { checkRateLimit } from '@/lib/rate-limit';
import { todayISO } from '@/lib/date';

export const runtime = 'nodejs';

const maskPhone = (phone: string) => {
  const digits = String(phone ?? '').replace(/\D/g, '');
  return digits.length <= 4 ? '****' : `****${digits.slice(-4)}`;
};

/**
 * POST /api/v1/hris/me/checkin
 * Konfirmasi kedatangan pelanggan oleh karyawan. Hanya membaca booking hari
 * ini dan menulis audit log; tidak mengubah status booking/pembayaran dan
 * tidak pernah mengembalikan nominal.
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, message: 'Belum login.' }, { status: 401 });
  }
  const employee = await getEmployeeByUserId(session.user.id);
  if (!employee) {
    return NextResponse.json(
      { success: false, message: 'Akun ini tidak terhubung ke data karyawan.' },
      { status: 404 }
    );
  }

  const limit = await checkRateLimit(`employee-checkin:${session.user.id}`, 20, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ success: false, message: 'Terlalu banyak percobaan. Coba lagi nanti.' }, { status: 429 });
  }

  try {
    const { code } = z.object({ code: z.string().trim().min(4).max(64) }).parse(await req.json());
    const today = todayISO();
    const booking = await prisma.booking.findFirst({
      where: { bookingCode: code.toUpperCase(), bookingDate: new Date(`${today}T00:00:00.000Z`) },
      select: {
        id: true,
        bookingCode: true,
        startHour: true,
        endHour: true,
        status: true,
        user: { select: { fullName: true, phone: true } },
        field: { select: { name: true, code: true } },
        payment: { select: { status: true } },
      },
    });
    if (!booking) {
      return NextResponse.json(
        { success: false, message: 'Booking dengan kode tersebut tidak ditemukan untuk hari ini.' },
        { status: 404 }
      );
    }

    const dayStart = new Date(`${today}T00:00:00+07:00`);
    const existing = await prisma.auditLog.findFirst({
      where: {
        action: 'EMPLOYEE_CUSTOMER_CHECKIN',
        entityId: booking.id,
        createdAt: { gte: dayStart },
      },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });

    if (!existing) {
      try {
        await recordAudit({
          action: 'EMPLOYEE_CUSTOMER_CHECKIN',
          entity: 'booking',
          entityId: booking.id,
          actorId: session.user.id,
          actorName: session.user.name ?? employee.nama,
          actorRole: 'EMPLOYEE',
          ip: clientIp(req),
          metadata: { bookingCode: booking.bookingCode },
        });
      } catch {
        return NextResponse.json(
          { success: false, message: 'Check-in tidak dapat dicatat. Hubungi admin.' },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({
      success: true,
      alreadyCheckedIn: Boolean(existing),
      checkedInAt: (existing?.createdAt ?? new Date()).toISOString(),
      booking: {
        code: booking.bookingCode,
        customerName: booking.user.fullName,
        customerPhoneMasked: maskPhone(booking.user.phone),
        field: booking.field.name,
        fieldCode: booking.field.code,
        startHour: booking.startHour,
        endHour: booking.endHour,
        bookingStatus: booking.status,
        paymentStatus: booking.payment?.status ?? 'PENDING',
      },
    });
  } catch {
    return NextResponse.json({ success: false, message: 'Kode booking tidak valid.' }, { status: 400 });
  }
}
