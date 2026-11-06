/**
 * Layanan Absensi & HRIS Mini KM7 Minisoccer.
 *
 * Menyimpan data ke PostgreSQL (lewat `@/lib/repo/hris.repo`).
 * Meliputi verifikasi selfie dan proteksi anti-backdating.
 */

import { nowWibHourMinute, todayISO } from '@/lib/date';
import {
  createAttendance,
  findAttendance,
  setClockOut,
  type AttendanceView,
} from '@/lib/repo/hris.repo';

export interface ClockInInput {
  employeeId: string;
  photoUrl: string; // URL foto selfie bukti kehadiran
  deviceTimestamp: string; // ISO string dari perangkat
  latitude?: number;
  longitude?: number;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  attendanceDate: string;
  clockInAt: string;
  clockOutAt?: string;
  photoUrl: string;
  status: 'PRESENT' | 'LATE';
  verifiedAntiBackdate: boolean;
}

/** Toleransi selisih waktu perangkat vs server (menit). */
const MAX_CLOCK_SKEW_MINUTES = 5;
/** Batas jam masuk sebelum dianggap terlambat (WIB). */
const LATE_AFTER = { hour: 8, minute: 15 };

function toRecord(view: AttendanceView): AttendanceRecord {
  return {
    id: view.id,
    employeeId: view.employeeId,
    attendanceDate: view.attendanceDate,
    clockInAt: view.clockInAt,
    clockOutAt: view.clockOutAt,
    photoUrl: view.photoUrl,
    status: view.status === 'LATE' ? 'LATE' : 'PRESENT',
    verifiedAntiBackdate: true,
  };
}

const timeWib = (iso: string) =>
  new Date(iso).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta' });

export class AttendanceService {
  /** Catat kehadiran (clock-in) dengan validasi timestamp server (anti-backdating). */
  async clockIn(
    input: ClockInInput
  ): Promise<{ success: boolean; record?: AttendanceRecord; message: string }> {
    const serverTime = new Date();
    const clientTime = new Date(input.deviceTimestamp);

    const skewMinutes = Math.abs(serverTime.getTime() - clientTime.getTime()) / (1000 * 60);
    if (Number.isNaN(clientTime.getTime()) || skewMinutes > MAX_CLOCK_SKEW_MINUTES) {
      return {
        success: false,
        message:
          'Gagal absensi: waktu perangkat tidak sinkron dengan waktu server (indikasi manipulasi waktu).',
      };
    }

    if (!input.photoUrl) {
      return { success: false, message: 'Foto selfie bukti kehadiran wajib disertakan.' };
    }

    const dateStr = todayISO();
    const existing = await findAttendance(input.employeeId, dateStr);
    if (existing) {
      return { success: false, message: 'Anda sudah melakukan clock-in hari ini.' };
    }

    const { hour, minute } = nowWibHourMinute(serverTime);
    const isLate = hour > LATE_AFTER.hour || (hour === LATE_AFTER.hour && minute > LATE_AFTER.minute);

    const view = await createAttendance({
      employeeId: input.employeeId,
      photoUrl: input.photoUrl,
      status: isLate ? 'LATE' : 'PRESENT',
      clockInAt: serverTime,
      latitude: input.latitude,
      longitude: input.longitude,
    });

    const record = toRecord(view);
    return {
      success: true,
      record,
      message: `Clock-in berhasil pada ${timeWib(record.clockInAt)} WIB. Status: ${
        record.status === 'LATE' ? 'Terlambat' : 'Tepat Waktu'
      }.`,
    };
  }

  /** Catat kepulangan (clock-out). */
  async clockOut(employeeId: string): Promise<{ success: boolean; message: string }> {
    const dateStr = todayISO();
    const existing = await findAttendance(employeeId, dateStr);

    if (!existing) {
      return { success: false, message: 'Belum ada data clock-in untuk hari ini.' };
    }
    if (existing.clockOutAt) {
      return { success: false, message: 'Anda sudah melakukan clock-out sebelumnya.' };
    }

    const view = await setClockOut(existing.id, new Date());
    return {
      success: true,
      message: `Clock-out berhasil pada ${timeWib(view.clockOutAt!)} WIB. Terima kasih atas kerja kerasnya!`,
    };
  }
}

export const attendanceService = new AttendanceService();
