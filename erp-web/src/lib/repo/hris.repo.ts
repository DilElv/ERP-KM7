/**
 * Repositori HRIS (tabel `employees`, `employee_shifts`, `attendance`).
 *
 * Semua akses data karyawan, shift, dan absensi lewat sini.
 */

import { prisma } from '@/lib/prisma';
import type { AttendanceStatus, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { todayISO } from '@/lib/date';
import { hashPassword } from '@/lib/password';

const toDbDate = (dateStr: string) => new Date(`${dateStr}T00:00:00.000Z`);
const fromDbDate = (d: Date) => d.toISOString().slice(0, 10);
const normalizeEmployeePhone = (raw: string) => {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
};
const PENDING_PHONE_PREFIX = '__PENDING_EMPLOYEE_PHONE__';
const isPendingEmployeePhone = (phone: string) => phone.startsWith(PENDING_PHONE_PREFIX);

const roleLabel = (role: string) =>
  role === 'ADMIN' ? 'Admin' : role === 'EMPLOYEE' ? 'Karyawan' : 'Pelanggan';

/**
 * Nomor WhatsApp adalah identitas login (unik). Jangan pernah menimpa akun lain:
 * tolak dengan pesan yang menyebut pemilik nomor agar admin tahu harus berbuat apa.
 */
const phoneInUseError = (message: string) => {
  const err = new Error(message);
  (err as Error & { code?: string }).code = 'PHONE_IN_USE';
  return err;
};

async function ensurePhoneAvailable(phone: string, exceptUserId?: string): Promise<void> {
  const existing = await prisma.user.findUnique({
    where: { phone },
    select: {
      id: true,
      fullName: true,
      role: true,
      employee: { select: { id: true } },
    },
  });
  if (!existing || existing.id === exceptUserId) return;

  if (existing.role === 'EMPLOYEE' && existing.employee) {
    throw phoneInUseError(
      `Nomor WhatsApp ${phone} sudah dipakai karyawan ${existing.fullName}. Gunakan nomor lain atau edit karyawan tersebut.`
    );
  }
  throw phoneInUseError(
    `Nomor WhatsApp ${phone} sudah terdaftar pada akun ${roleLabel(existing.role)} (${existing.fullName}) dan tidak dapat dipakai untuk karyawan. Gunakan nomor lain.`
  );
}

/* ------------------------------------------------------------------ */
/* Karyawan                                                            */
/* ------------------------------------------------------------------ */

export interface EmployeeView {
  id: string; // employee.id
  userId: string;
  nama: string;
  posisi: string;
  phone: string | null;
  email: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  /** Upah harian (IDR) untuk payroll otomatis. */
  dailyRate: number;
  /** Shift hari ini (mis. "07:00 - 15:00 WIB"), kosong bila tidak ada. */
  shift: string;
  /** Jumlah riwayat shift + absensi + payroll. */
  historyCount: number;
  /** Hanya karyawan tanpa riwayat dan bukan ADMIN yang boleh dihapus permanen. */
  canDeletePermanently: boolean;
}

type RawEmployee = {
  id: string;
  position: string;
  isActive: boolean;
  dailyRate: number;
  user: { id: string; fullName: string; phone: string; email: string | null; role: string };
  shifts: { startTime: string; endTime: string }[];
  _count: { shifts: number; attendances: number; payrolls: number };
};

const mapEmployee = (e: RawEmployee): EmployeeView => {
  const historyCount = e._count.shifts + e._count.attendances + e._count.payrolls;
  return {
    id: e.id,
    userId: e.user.id,
    nama: e.user.fullName,
    posisi: e.position,
    phone: isPendingEmployeePhone(e.user.phone) ? null : e.user.phone,
    email: e.user.email,
    status: e.isActive ? 'ACTIVE' : 'INACTIVE',
    dailyRate: e.dailyRate ?? 0,
    shift: e.shifts[0] ? `${e.shifts[0].startTime} - ${e.shifts[0].endTime} WIB` : '',
    historyCount,
    canDeletePermanently: historyCount === 0 && e.user.role !== 'ADMIN',
  };
};

const employeeInclude = (date: string) => ({
  user: { select: { id: true, fullName: true, phone: true, email: true, role: true } },
  shifts: {
    where: { shiftDate: toDbDate(date) },
    select: { startTime: true, endTime: true },
  },
  _count: { select: { shifts: true, attendances: true, payrolls: true } },
});

/** Daftar karyawan + shift pada tanggal tertentu (default: hari ini). */
export async function listEmployees(date: string = todayISO()): Promise<EmployeeView[]> {
  const rows = await prisma.employee.findMany({
    include: employeeInclude(date),
    orderBy: { createdAt: 'asc' },
  });
  return rows.map(mapEmployee);
}

/** Karyawan berdasarkan userId (dipakai setelah login). */
export async function getEmployeeByUserId(
  userId: string,
  date: string = todayISO()
): Promise<EmployeeView | undefined> {
  const row = await prisma.employee.findUnique({
    where: { userId },
    include: employeeInclude(date),
  });
  return row ? mapEmployee(row) : undefined;
}

/** Karyawan berdasarkan id employee. */
export async function getEmployeeById(
  id: string,
  date: string = todayISO()
): Promise<EmployeeView | undefined> {
  const row = await prisma.employee.findUnique({
    where: { id },
    include: employeeInclude(date),
  });
  return row ? mapEmployee(row) : undefined;
}

export interface UpsertEmployeeInput {
  nama: string;
  phone?: string;
  posisi: string;
  email?: string;
  password?: string;
  status?: 'ACTIVE' | 'INACTIVE';
  dailyRate?: number;
}

/** Tambah karyawan baru (sekaligus membuat akun User-nya). */
export async function createEmployee(input: UpsertEmployeeInput): Promise<EmployeeView> {
  const requestedPhone = normalizeEmployeePhone(input.phone ?? '');
  if (requestedPhone && !/^62\d{7,14}$/.test(requestedPhone)) {
    throw new Error('Nomor WhatsApp karyawan tidak valid.');
  }
  // Kolom phone pada User masih wajib demi kompatibilitas booking pelanggan.
  // Untuk karyawan yang belum diberi nomor, pakai penanda internal unik dan
  // sembunyikan dari HRIS sampai Admin mengisinya.
  const phone = requestedPhone || `${PENDING_PHONE_PREFIX}${randomUUID()}`;
  if (requestedPhone) await ensurePhoneAvailable(requestedPhone);
  const email = input.email?.trim().toLowerCase() || null;
  const passwordHash = input.password ? hashPassword(input.password) : undefined;
  const user = await prisma.user.upsert({
    where: { phone },
    update: {
      fullName: input.nama,
      role: 'EMPLOYEE',
      ...(email ? { email } : {}),
      ...(passwordHash ? { passwordHash } : {}),
      isActive: (input.status ?? 'ACTIVE') === 'ACTIVE',
    },
    create: {
      fullName: input.nama,
      phone,
      role: 'EMPLOYEE',
      email,
      passwordHash,
      isActive: (input.status ?? 'ACTIVE') === 'ACTIVE',
    },
  });
  const employee = await prisma.employee.upsert({
    where: { userId: user.id },
    update: {
      position: input.posisi,
      isActive: (input.status ?? 'ACTIVE') === 'ACTIVE',
      ...(typeof input.dailyRate === 'number' ? { dailyRate: Math.max(0, Math.round(input.dailyRate)) } : {}),
    },
    create: {
      userId: user.id,
      position: input.posisi,
      dailyRate: Math.max(0, Math.round(input.dailyRate ?? 0)),
      joinDate: toDbDate(todayISO()),
      isActive: (input.status ?? 'ACTIVE') === 'ACTIVE',
    },
  });
  const view = await getEmployeeById(employee.id);
  return view!;
}

/** Perbarui data karyawan. */
export async function updateEmployee(
  id: string,
  input: Partial<UpsertEmployeeInput>
): Promise<EmployeeView> {
  const employee = await prisma.employee.findUnique({ where: { id }, select: { userId: true } });
  if (!employee) throw new Error('Karyawan tidak ditemukan.');

  const userData: Record<string, unknown> = {};
  if (input.nama !== undefined) userData.fullName = input.nama;
  if (input.phone?.trim()) {
    const phone = normalizeEmployeePhone(input.phone);
    if (!/^62\d{7,14}$/.test(phone)) throw new Error('Nomor WhatsApp karyawan tidak valid.');
    await ensurePhoneAvailable(phone, employee.userId);
    userData.phone = phone;
  }
  if (input.email !== undefined) userData.email = input.email.trim().toLowerCase() || null;
  if (input.password) userData.passwordHash = hashPassword(input.password);
  if (input.status !== undefined) userData.isActive = input.status === 'ACTIVE';
  if (Object.keys(userData).length) {
    await prisma.user.update({ where: { id: employee.userId }, data: userData });
  }

  const empData: Record<string, unknown> = {};
  if (input.posisi !== undefined) empData.position = input.posisi;
  if (input.status !== undefined) empData.isActive = input.status === 'ACTIVE';
  if (input.dailyRate !== undefined) empData.dailyRate = Math.max(0, Math.round(input.dailyRate));
  if (Object.keys(empData).length) {
    await prisma.employee.update({ where: { id }, data: empData });
  }

  const view = await getEmployeeById(id);
  return view!;
}

/**
 * Hapus permanen karyawan yang belum memiliki riwayat HRIS.
 *
 * Karyawan dengan shift/absensi/payroll atau akun ADMIN sengaja ditolak agar
 * jejak penggajian dan akses admin tidak hilang. UI menawarkan Nonaktifkan
 * sebagai alternatif untuk karyawan yang sudah memiliki riwayat.
 */
export async function deleteEmployeePermanently(
  id: string
): Promise<{ nama: string }> {
  const employee = await prisma.employee.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, fullName: true, role: true } },
      _count: { select: { shifts: true, attendances: true, payrolls: true } },
    },
  });
  if (!employee) {
    const err = new Error('Karyawan tidak ditemukan.');
    (err as Error & { code?: string }).code = 'EMPLOYEE_NOT_FOUND';
    throw err;
  }
  if (employee.user.role === 'ADMIN') {
    const err = new Error('Akun admin tidak dapat dihapus dari HRIS.');
    (err as Error & { code?: string }).code = 'EMPLOYEE_IS_ADMIN';
    throw err;
  }
  const history =
    employee._count.shifts + employee._count.attendances + employee._count.payrolls;
  if (history > 0) {
    const err = new Error(
      `${employee.user.fullName} memiliki riwayat shift/absensi/payroll sehingga tidak dapat dihapus permanen. Gunakan Nonaktifkan.`
    );
    (err as Error & { code?: string }).code = 'EMPLOYEE_HAS_HISTORY';
    throw err;
  }

  await prisma.$transaction([
    prisma.employee.delete({ where: { id } }),
    prisma.user.delete({ where: { id: employee.userId } }),
  ]);
  return { nama: employee.user.fullName };
}

/** Atur shift karyawan pada satu tanggal (buat/perbarui). */
export async function setShift(
  employeeId: string,
  date: string,
  startTime: string,
  endTime: string,
  notes?: string
): Promise<void> {
  const existing = await prisma.shift.findFirst({
    where: { employeeId, shiftDate: toDbDate(date) },
    select: { id: true },
  });
  if (existing) {
    await prisma.shift.update({
      where: { id: existing.id },
      data: { startTime, endTime, notes: notes ?? null },
    });
  } else {
    await prisma.shift.create({
      data: { employeeId, shiftDate: toDbDate(date), startTime, endTime, notes: notes ?? null },
    });
  }
}

/** Hapus shift karyawan pada satu tanggal. Gagal bila shift sudah punya absensi. */
export async function deleteShift(employeeId: string, date: string): Promise<number> {
  const shifts = await prisma.shift.findMany({
    where: { employeeId, shiftDate: toDbDate(date) },
    select: { id: true },
  });
  if (shifts.length === 0) return 0;

  // FK attendance.shiftId memakai ON DELETE SET NULL, jadi deleteMany tidak
  // otomatis gagal. Cek eksplisit agar absensi tidak kehilangan relasi shift.
  const attendanceCount = await prisma.attendance.count({
    where: { shiftId: { in: shifts.map((shift) => shift.id) } },
  });
  if (attendanceCount > 0) {
    const err = new Error('Shift sudah memiliki absensi sehingga tidak bisa dihapus.');
    (err as Error & { code?: string }).code = 'SHIFT_HAS_ATTENDANCE';
    throw err;
  }

  const result = await prisma.shift.deleteMany({
    where: { id: { in: shifts.map((shift) => shift.id) } },
  });
  return result.count;
}

/* ------------------------------------------------------------------ */
/* Shift                                                               */
/* ------------------------------------------------------------------ */

export interface ShiftView {
  date: string; // YYYY-MM-DD
  startTime: string;
  endTime: string;
  notes?: string;
  updatedAt?: string;
  createdAt?: string;
}

/** Daftar shift seorang karyawan mulai `fromDate` selama `days` hari. */
export async function listShifts(
  employeeId: string,
  fromDate: string,
  days = 7
): Promise<ShiftView[]> {
  const from = toDbDate(fromDate);
  const to = new Date(from.getTime() + (days - 1) * 86_400_000);
  const rows = await prisma.shift.findMany({
    where: { employeeId, shiftDate: { gte: from, lte: to } },
    orderBy: { shiftDate: 'asc' },
  });
  return rows.map((r) => ({
    date: fromDbDate(r.shiftDate),
    startTime: r.startTime,
    endTime: r.endTime,
    notes: r.notes ?? undefined,
    updatedAt: r.updatedAt.toISOString(),
    createdAt: r.createdAt.toISOString(),
  }));
}

/** Shift seorang karyawan pada satu tanggal (untuk toleransi absensi). */
export async function getShiftForEmployeeDate(
  employeeId: string,
  date: string
): Promise<ShiftView | undefined> {
  const row = await prisma.shift.findFirst({
    where: { employeeId, shiftDate: toDbDate(date) },
  });
  if (!row) return undefined;
  return {
    date: fromDbDate(row.shiftDate),
    startTime: row.startTime,
    endTime: row.endTime,
    notes: row.notes ?? undefined,
  };
}

/* ------------------------------------------------------------------ */
/* Absensi                                                             */
/* ------------------------------------------------------------------ */

export interface AttendanceView {
  id: string;
  employeeId: string;
  employeeName?: string;
  attendanceDate: string;
  clockInAt: string;
  clockOutAt?: string;
  photoUrl: string;
  clockOutPhotoUrl?: string;
  status: 'PRESENT' | 'LATE' | 'ABSENT';
  scheduleDispute: boolean;
}

type RawAttendance = {
  id: string;
  employeeId: string;
  attendanceDate: Date;
  clockInAt: Date;
  clockOutAt: Date | null;
  clockInPhotoUrl: string;
  clockOutPhotoUrl: string | null;
  status: AttendanceStatus;
  scheduleDispute: boolean;
  employee?: { user: { fullName: string } };
};

const mapAttendance = (a: RawAttendance): AttendanceView => ({
  id: a.id,
  employeeId: a.employeeId,
  employeeName: a.employee?.user.fullName,
  attendanceDate: fromDbDate(a.attendanceDate),
  clockInAt: a.clockInAt.toISOString(),
  clockOutAt: a.clockOutAt?.toISOString(),
  photoUrl: a.clockInPhotoUrl,
  clockOutPhotoUrl: a.clockOutPhotoUrl ?? undefined,
  status: a.status as AttendanceView['status'],
  scheduleDispute: a.scheduleDispute,
});

/** Absensi karyawan pada satu tanggal. */
export async function findAttendance(
  employeeId: string,
  date: string = todayISO()
): Promise<AttendanceView | undefined> {
  const row = await prisma.attendance.findFirst({
    where: { employeeId, attendanceDate: toDbDate(date) },
  });
  return row ? mapAttendance(row) : undefined;
}

/** Daftar absensi pada satu tanggal (default: hari ini). */
export async function listAttendance(date: string = todayISO()): Promise<AttendanceView[]> {
  const rows = await prisma.attendance.findMany({
    where: { attendanceDate: toDbDate(date) },
    include: { employee: { select: { user: { select: { fullName: true } } } } },
    orderBy: { clockInAt: 'asc' },
  });
  return rows.map(mapAttendance);
}

/** Riwayat absensi pribadi (terbaru lebih dulu) — hanya data karyawan sendiri. */
export async function listAttendanceHistory(
  employeeId: string,
  limit = 30
): Promise<AttendanceView[]> {
  const rows = await prisma.attendance.findMany({
    where: { employeeId },
    orderBy: [{ attendanceDate: 'desc' }, { clockInAt: 'desc' }],
    take: Math.min(Math.max(limit, 1), 100),
  });
  return rows.map(mapAttendance);
}

export interface CreateAttendanceInput {
  employeeId: string;
  photoUrl: string;
  status: 'PRESENT' | 'LATE';
  clockInAt: Date;
  latitude?: number;
  longitude?: number;
  /** Bukti perubahan shift; tidak mengubah jadwal resmi. */
  scheduleDispute?: boolean;
}

/** Catat absensi masuk. */
export async function createAttendance(input: CreateAttendanceInput): Promise<AttendanceView> {
  const dateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(
    input.clockInAt
  );
  const shift = await prisma.shift.findFirst({
    where: { employeeId: input.employeeId, shiftDate: toDbDate(dateStr) },
    select: { id: true },
  });

  const row = await prisma.attendance.create({
    data: {
      employeeId: input.employeeId,
      shiftId: shift?.id ?? null,
      attendanceDate: toDbDate(dateStr),
      clockInAt: input.clockInAt,
      clockInPhotoUrl: input.photoUrl,
      status: input.status,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      scheduleDispute: input.scheduleDispute ?? false,
    },
  });
  return mapAttendance(row);
}

/** Catat absensi keluar. */
export async function setClockOut(id: string, at: Date, photoUrl: string): Promise<AttendanceView> {
  const row = await prisma.attendance.update({
    where: { id },
    data: { clockOutAt: at, clockOutPhotoUrl: photoUrl },
  });
  return mapAttendance(row);
}

/* ------------------------------------------------------------------ */
/* Bukti perubahan shift (screenshot WhatsApp + OCR)                   */
/* ------------------------------------------------------------------ */

export interface ShiftChangeEvidenceView {
  id: string;
  employeeId: string;
  employeeName?: string;
  attendanceId?: string | null;
  attendanceDate: string;
  reason: string;
  screenshotUrl: string;
  ocrStatus: 'PENDING' | 'SUCCESS' | 'FAILED';
  ocrModel?: string | null;
  ocrError?: string | null;
  detectedName?: string | null;
  detectedDivision?: string | null;
  detectedDate?: string | null;
  dateText?: string | null;
  messageTime?: string | null;
  newStartTime?: string | null;
  newEndTime?: string | null;
  existingShiftCode?: string | null;
  isOff: boolean;
  initialStartTime?: string | null;
  initialEndTime?: string | null;
  initialShiftCode?: string | null;
  evidenceStatus: string;
  reviewStatus: string;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  reviewNote?: string | null;
  createdAt: string;
  updatedAt: string;
}

type RawShiftChangeEvidence = {
  id: string;
  employeeId: string;
  attendanceId: string | null;
  attendanceDate: Date;
  reason: string;
  screenshotUrl: string;
  ocrStatus: string;
  ocrModel: string | null;
  ocrError: string | null;
  detectedName: string | null;
  detectedDivision: string | null;
  detectedDate: string | null;
  dateText: string | null;
  messageTime: string | null;
  newStartTime: string | null;
  newEndTime: string | null;
  existingShiftCode: string | null;
  isOff: boolean;
  initialStartTime: string | null;
  initialEndTime: string | null;
  initialShiftCode: string | null;
  evidenceStatus: string;
  reviewStatus: string;
  reviewedByName: string | null;
  reviewedAt: Date | null;
  reviewNote: string | null;
  createdAt: Date;
  updatedAt: Date;
  employee?: { user: { fullName: string } };
};

const mapShiftChangeEvidence = (row: RawShiftChangeEvidence): ShiftChangeEvidenceView => ({
  id: row.id,
  employeeId: row.employeeId,
  employeeName: row.employee?.user.fullName,
  attendanceId: row.attendanceId,
  attendanceDate: fromDbDate(row.attendanceDate),
  reason: row.reason,
  screenshotUrl: row.screenshotUrl,
  ocrStatus: row.ocrStatus as ShiftChangeEvidenceView['ocrStatus'],
  ocrModel: row.ocrModel,
  ocrError: row.ocrError,
  detectedName: row.detectedName,
  detectedDivision: row.detectedDivision,
  detectedDate: row.detectedDate,
  dateText: row.dateText,
  messageTime: row.messageTime,
  newStartTime: row.newStartTime,
  newEndTime: row.newEndTime,
  existingShiftCode: row.existingShiftCode,
  isOff: row.isOff,
  initialStartTime: row.initialStartTime,
  initialEndTime: row.initialEndTime,
  initialShiftCode: row.initialShiftCode,
  evidenceStatus: row.evidenceStatus,
  reviewStatus: row.reviewStatus,
  reviewedByName: row.reviewedByName,
  reviewedAt: row.reviewedAt?.toISOString() ?? null,
  reviewNote: row.reviewNote,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

export interface CreateShiftChangeEvidenceInput {
  employeeId: string;
  attendanceDate: string;
  reason: string;
  screenshotUrl: string;
  ocrStatus: 'PENDING' | 'SUCCESS' | 'FAILED';
  ocrModel?: string | null;
  ocrError?: string | null;
  ocrRaw?: unknown;
  detectedName?: string | null;
  detectedDivision?: string | null;
  detectedDate?: string | null;
  dateText?: string | null;
  messageTime?: string | null;
  newStartTime?: string | null;
  newEndTime?: string | null;
  existingShiftCode?: string | null;
  isOff?: boolean;
  initialStartTime?: string | null;
  initialEndTime?: string | null;
  initialShiftCode?: string | null;
}

export async function createShiftChangeEvidence(
  input: CreateShiftChangeEvidenceInput
): Promise<ShiftChangeEvidenceView> {
  const row = await prisma.shiftChangeEvidence.create({
    data: {
      employeeId: input.employeeId,
      attendanceDate: toDbDate(input.attendanceDate),
      reason: input.reason,
      screenshotUrl: input.screenshotUrl,
      ocrStatus: input.ocrStatus,
      ocrModel: input.ocrModel ?? null,
      ocrError: input.ocrError ?? null,
      ocrRaw:
        input.ocrRaw === undefined || input.ocrRaw === null
          ? undefined
          : (input.ocrRaw as Prisma.InputJsonValue),
      detectedName: input.detectedName ?? null,
      detectedDivision: input.detectedDivision ?? null,
      detectedDate: input.detectedDate ?? null,
      dateText: input.dateText ?? null,
      messageTime: input.messageTime ?? null,
      newStartTime: input.newStartTime ?? null,
      newEndTime: input.newEndTime ?? null,
      existingShiftCode: input.existingShiftCode ?? null,
      isOff: input.isOff ?? false,
      initialStartTime: input.initialStartTime ?? null,
      initialEndTime: input.initialEndTime ?? null,
      initialShiftCode: input.initialShiftCode ?? null,
    },
    include: { employee: { select: { user: { select: { fullName: true } } } } },
  });
  return mapShiftChangeEvidence(row);
}

/** Bukti terbaru milik karyawan pada satu tanggal. */
export async function findShiftChangeEvidence(
  employeeId: string,
  date: string
): Promise<ShiftChangeEvidenceView | undefined> {
  const row = await prisma.shiftChangeEvidence.findFirst({
    where: { employeeId, attendanceDate: toDbDate(date) },
    orderBy: { createdAt: 'desc' },
    include: { employee: { select: { user: { select: { fullName: true } } } } },
  });
  return row ? mapShiftChangeEvidence(row) : undefined;
}

export async function getShiftChangeEvidenceById(
  id: string,
  employeeId?: string
): Promise<ShiftChangeEvidenceView | undefined> {
  const row = await prisma.shiftChangeEvidence.findFirst({
    where: { id, ...(employeeId ? { employeeId } : {}) },
    include: { employee: { select: { user: { select: { fullName: true } } } } },
  });
  return row ? mapShiftChangeEvidence(row) : undefined;
}

/** Hubungkan bukti ke absensi (satu bukti hanya untuk satu absensi). */
export async function linkShiftChangeEvidence(
  id: string,
  attendanceId: string
): Promise<void> {
  await prisma.shiftChangeEvidence.update({
    where: { id },
    data: { attendanceId },
  });
}

/** Daftar bukti untuk audit admin pada satu tanggal. */
export async function listShiftChangeEvidence(
  date: string
): Promise<ShiftChangeEvidenceView[]> {
  const rows = await prisma.shiftChangeEvidence.findMany({
    where: { attendanceDate: toDbDate(date) },
    orderBy: { createdAt: 'desc' },
    include: { employee: { select: { user: { select: { fullName: true } } } } },
  });
  return rows.map(mapShiftChangeEvidence);
}

/** Tinjau bukti secara manual. Tidak mengubah jadwal resmi. */
export async function reviewShiftChangeEvidence(
  id: string,
  input: {
    reviewStatus: 'VERIFIED' | 'REJECTED';
    reviewedById?: string | null;
    reviewedByName?: string | null;
    reviewNote?: string | null;
  }
): Promise<ShiftChangeEvidenceView> {
  const row = await prisma.shiftChangeEvidence.update({
    where: { id },
    data: {
      reviewStatus: input.reviewStatus,
      reviewedById: input.reviewedById ?? null,
      reviewedByName: input.reviewedByName ?? null,
      reviewedAt: new Date(),
      reviewNote: input.reviewNote ?? null,
    },
    include: { employee: { select: { user: { select: { fullName: true } } } } },
  });
  return mapShiftChangeEvidence(row);
}
