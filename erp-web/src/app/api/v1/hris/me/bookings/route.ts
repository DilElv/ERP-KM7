import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { getEmployeeByUserId } from '@/lib/repo/hris.repo';
import { todayISO } from '@/lib/date';

export const runtime = 'nodejs';

const maskPhone = (phone: string) => {
  const digits = String(phone ?? '').replace(/\D/g, '');
  return digits.length <= 4 ? '****' : `****${digits.slice(-4)}`;
};

const addDays = (date: string, days: number) =>
  new Date(new Date(`${date}T00:00:00.000Z`).getTime() + days * 86_400_000)
    .toISOString()
    .slice(0, 10);

/**
 * GET /api/v1/hris/me/bookings
 * Tugas booking operasional untuk karyawan yang login. Sengaja tidak
 * mengembalikan nominal, bukti bayar, atau data pelanggan selain nama dan
 * nomor yang dimasker. Hanya booking hari ini sampai 7 hari ke depan.
 */
export async function GET() {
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

  const today = todayISO();
  const rows = await prisma.booking.findMany({
    where: {
      bookingDate: {
        gte: new Date(`${today}T00:00:00.000Z`),
        lte: new Date(`${addDays(today, 7)}T00:00:00.000Z`),
      },
      status: { not: 'CANCELLED' },
    },
    orderBy: [{ bookingDate: 'asc' }, { startHour: 'asc' }],
    select: {
      id: true,
      bookingCode: true,
      bookingDate: true,
      startHour: true,
      endHour: true,
      status: true,
      user: { select: { fullName: true, phone: true } },
      field: { select: { code: true, name: true } },
      payment: { select: { status: true } },
    },
    take: 100,
  });

  return NextResponse.json({
    success: true,
    today,
    bookings: rows.map((row) => ({
      id: row.id,
      code: row.bookingCode,
      date: row.bookingDate.toISOString().slice(0, 10),
      startHour: row.startHour,
      endHour: row.endHour,
      field: row.field.name,
      fieldCode: row.field.code,
      customerName: row.user.fullName,
      customerPhoneMasked: maskPhone(row.user.phone),
      bookingStatus: row.status,
      paymentStatus: row.payment?.status ?? 'PENDING',
    })),
  });
}
