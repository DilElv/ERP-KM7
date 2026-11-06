/**
 * Seed database KM7 Minisoccer ERP.
 * Sumber data: mock-data (fields, holidays, jadwal) + KM7 Rate Card (pricing).
 *
 * Jalankan:  npm run db:seed   →   atau  npx prisma db seed
 */
import { PrismaClient, Role, ScheduleSlotStatus } from '@prisma/client';
import {
  EMPLOYEES_SEED,
  EXTERNAL_REVENUE_SEED,
  FIELDS,
  HOLIDAYS,
  SCHEDULE_SEED,
  TRANSACTIONS_SEED,
} from '../src/lib/mock-data';
import { PRICING_RULES } from '../src/modules/pricing/pricing';
import { todayISO } from '../src/lib/date';

const prisma = new PrismaClient();

const asDate = (yyyyMmDd: string) => new Date(`${yyyyMmDd}T00:00:00.000Z`);

async function main() {
  /* 1. Dynamic Pricing (KM7 Rate Card) ------------------------------ */
  await prisma.pricingRule.deleteMany();
  await prisma.pricingRule.createMany({
    data: PRICING_RULES.map((r) => ({
      dayType: r.dayType,
      startHour: r.startHour,
      endHour: r.endHour,
      pricePer2Hours: r.pricePer2Hours,
    })),
  });
  console.log(`✔ pricing_rules: ${PRICING_RULES.length} baris`);

  /* 2. Hari libur nasional ----------------------------------------- */
  await prisma.holiday.deleteMany();
  await prisma.holiday.createMany({
    data: HOLIDAYS.map((h) => ({ date: asDate(h.date), name: h.name })),
  });
  console.log(`✔ holidays: ${HOLIDAYS.length} baris`);

  /* 3. Lapangan ----------------------------------------------------- */
  for (const code of ['A', 'B'] as const) {
    const f = FIELDS[code];
    await prisma.field.upsert({
      where: { code },
      update: { name: f.label, dimensions: f.size, specs: f.specs },
      create: { code, name: f.label, dimensions: f.size, specs: f.specs },
    });
  }
  const fields = await prisma.field.findMany();
  const fieldIdByCode = Object.fromEntries(fields.map((f) => [f.code, f.id]));
  console.log(`✔ fields: ${fields.length} baris`);

  /* 4. Users & Karyawan -------------------------------------------- */
  await prisma.user.upsert({
    where: { phone: '6280000000001' },
    update: { fullName: 'Admin KM7', role: Role.ADMIN },
    create: {
      fullName: 'Admin KM7',
      email: 'admin@km7minisoccer.id',
      phone: '6280000000001',
      role: Role.ADMIN,
    },
  });

  const employeeIdByPhone: Record<string, string> = {};
  for (const e of EMPLOYEES_SEED) {
    const user = await prisma.user.upsert({
      where: { phone: e.phone },
      update: { fullName: e.nama, role: Role.EMPLOYEE },
      create: { fullName: e.nama, phone: e.phone, role: Role.EMPLOYEE },
    });
    const employee = await prisma.employee.upsert({
      where: { userId: user.id },
      update: { position: e.posisi, isActive: e.status === 'ACTIVE' },
      create: {
        userId: user.id,
        position: e.posisi,
        joinDate: asDate('2025-01-01'),
        isActive: e.status === 'ACTIVE',
      },
    });
    employeeIdByPhone[e.phone] = employee.id;
  }
  console.log(`✔ users & karyawan: 1 admin + ${EMPLOYEES_SEED.length} staf`);

  /* 4b. Shift karyawan (hari ini s/d 7 hari ke depan) ---------------- */
  await prisma.attendance.deleteMany();
  await prisma.shift.deleteMany();

  const parseShift = (s: string) => {
    const m = s.match(/(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})/);
    return m ? { start: m[1], end: m[2] } : { start: '08:00', end: '16:00' };
  };
  const baseDay = asDate(todayISO());
  let shiftCount = 0;
  for (const e of EMPLOYEES_SEED) {
    const { start, end } = parseShift(e.shift);
    for (let d = 0; d < 7; d++) {
      const day = new Date(baseDay.getTime() + d * 86_400_000).toISOString().slice(0, 10);
      await prisma.shift.create({
        data: {
          employeeId: employeeIdByPhone[e.phone],
          shiftDate: asDate(day),
          startTime: start,
          endTime: end,
        },
      });
      shiftCount++;
    }
  }
  console.log(`✔ employee_shifts: ${shiftCount} baris`);

  /* 5. Jadwal contoh (2026-10-14) ---------------------------------- */
  // Ulasan & audit log ikut direset supaya seed = keadaan bersih.
  await prisma.review.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.fieldSchedule.deleteMany();
  await prisma.fieldSchedule.createMany({
    data: SCHEDULE_SEED.map((s) => ({
      fieldId: fieldIdByCode[s.field],
      date: asDate(s.date),
      hour: s.hour,
      status: s.status as ScheduleSlotStatus,
      bookedBy: s.bookedBy ?? null,
      price: s.price ?? null,
      blockReason: s.status === 'BLOCKED' ? s.bookedBy ?? 'Maintenance' : null,
    })),
  });
  console.log(`✔ field_schedules: ${SCHEDULE_SEED.length} baris`);

  /* 6. Pendapatan eksternal (parkir) -------------------------------- */
  await prisma.externalRevenue.deleteMany();
  await prisma.externalRevenue.createMany({
    data: EXTERNAL_REVENUE_SEED.map((r) => ({
      type: r.kategori,
      amount: r.nominal,
      description: r.deskripsi,
      source: r.sumber,
      method: r.metode,
      status: r.status,
      reportedByPhone: '6280000000001',
      revenueDate: asDate(r.tanggal),
      syncedToSheets: r.syncedToSheets,
    })),
  });
  console.log(`✔ external_revenues: ${EXTERNAL_REVENUE_SEED.length} baris`);

  /* 7. Ledger transaksi --------------------------------------------- */
  await prisma.transaction.deleteMany();
  await prisma.transaction.createMany({
    data: TRANSACTIONS_SEED.map((t) => ({
      type: t.Kategori.startsWith('EXTERNAL') ? 'EXTERNAL_REVENUE' : 'BOOKING_REVENUE',
      amount: t.Nominal,
      description: t.Deskripsi,
      category: t.Kategori,
      source: t.Sumber,
      method: t.Metode,
      status: t.Status,
      transactionDate: asDate(t.Tanggal),
      syncedToSheets: t.Status === 'VERIFIED',
    })),
  });
  console.log(`✔ transactions: ${TRANSACTIONS_SEED.length} baris`);

  console.log('\n🌱 Seed selesai.');
}

main()
  .catch((e) => {
    console.error('❌ Seed gagal:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
