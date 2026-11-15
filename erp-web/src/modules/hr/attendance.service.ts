/**
 * Layanan Absensi & HRIS Mini KM7 Minisoccer.
 *
 * Menyimpan data ke PostgreSQL (lewat `@/lib/repo/hris.repo`).
 * Meliputi verifikasi selfie dan proteksi anti-backdating.
 */

import { nowWibHourMinute, todayISO, wibDateOffset } from '@/lib/date';
import { validateAttendanceLocation } from '@/lib/geo';
import {
  createAttendance,
  findAttendance,
  getShiftChangeEvidenceById,
  getShiftForEmployeeDate,
  linkShiftChangeEvidence,
  setClockOut,
  type AttendanceView,
} from '@/lib/repo/hris.repo';

export interface ClockInInput {
  employeeId: string;
  photoUrl: string; // URL foto selfie bukti kehadiran
  deviceTimestamp: string; // ISO string dari perangkat
  latitude?: number;
  longitude?: number;
  /** Bukti perubahan shift yang sudah diunggah (opsional). */
  shiftChangeId?: string;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  attendanceDate: string;
  clockInAt: string;
  clockOutAt?: string;
  photoUrl: string;
  status: 'PRESENT' | 'LATE';
  scheduleDispute: boolean;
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
    scheduleDispute: view.scheduleDispute,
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

    const location = await validateAttendanceLocation(input.latitude, input.longitude);
    if (!location.ok) {
      return { success: false, message: location.message };
    }

    const dateStr = todayISO();
    const existing = await findAttendance(input.employeeId, dateStr);
    if (existing) {
      return { success: false, message: 'Anda sudah melakukan clock-in hari ini.' };
    }

    const { hour, minute } = nowWibHourMinute(serverTime);

    // Bukti perubahan shift tidak mengubah jadwal resmi. Bila ada, kehadiran
    // tetap dicatat tetapi status terlambat tidak difinalkan; admin meninjau
    // bukti secara terpisah.
    let scheduleDispute = false;
    if (input.shiftChangeId) {
      const evidence = await getShiftChangeEvidenceById(input.shiftChangeId, input.employeeId);
      if (!evidence || evidence.attendanceId) {
        return { success: false, message: 'Bukti perubahan shift tidak valid atau sudah dipakai.' };
      }
      if (evidence.attendanceDate !== dateStr) {
        return { success: false, message: 'Bukti perubahan shift bukan untuk tanggal hari ini.' };
      }
      scheduleDispute = true;
    }

    // Toleransi mengikuti jam mulai shift hari itu (Pagi/Siang/Sore/Malam).
    // Bila belum ada jadwal, gunakan batas lama 08:15.
    const shift = await getShiftForEmployeeDate(input.employeeId, dateStr);
    let lateHour = LATE_AFTER.hour;
    let lateMinute = LATE_AFTER.minute;
    if (shift) {
      const [startHour, startMinute] = shift.startTime.split(':').map(Number);
      if (Number.isFinite(startHour) && Number.isFinite(startMinute)) {
        lateHour = startHour;
        lateMinute = startMinute + 15;
        if (lateMinute >= 60) {
          lateHour += Math.floor(lateMinute / 60);
          lateMinute %= 60;
        }
      }
    }
    const isLate = !scheduleDispute && (hour > lateHour || (hour === lateHour && minute > lateMinute));

    const view = await createAttendance({
      employeeId: input.employeeId,
      photoUrl: input.photoUrl,
      status: isLate ? 'LATE' : 'PRESENT',
      clockInAt: serverTime,
      latitude: input.latitude,
      longitude: input.longitude,
      scheduleDispute,
    });

    if (scheduleDispute && input.shiftChangeId) {
      await linkShiftChangeEvidence(input.shiftChangeId, view.id);
    }

    const record = toRecord(view);
    return {
      success: true,
      record,
      message: scheduleDispute
        ? `Clock-in berhasil pada ${timeWib(record.clockInAt)} WIB. Kehadiran dicatat; perubahan shift masih menunggu verifikasi admin dan status terlambat belum difinalkan.`
        : `Clock-in berhasil pada ${timeWib(record.clockInAt)} WIB. Status: ${
            record.status === 'LATE' ? 'Terlambat' : 'Tepat Waktu'
          }.`,
    };
  }

  /** Catat kepulangan (clock-out). */
  async clockOut(
    employeeId: string,
    input: { photoUrl: string; deviceTimestamp: string; latitude?: number; longitude?: number }
  ): Promise<{ success: boolean; message: string }> {
    const serverTime = new Date();
    const clientTime = new Date(input.deviceTimestamp);
    const skewMinutes = Math.abs(serverTime.getTime() - clientTime.getTime()) / (1000 * 60);
    if (Number.isNaN(clientTime.getTime()) || skewMinutes > MAX_CLOCK_SKEW_MINUTES) {
      return { success: false, message: 'Gagal clock-out: waktu perangkat tidak sinkron dengan server.' };
    }
    if (!input.photoUrl) return { success: false, message: 'Foto selfie check-out wajib disertakan.' };
    const location = await validateAttendanceLocation(input.latitude, input.longitude);
    if (!location.ok) return { success: false, message: location.message };
    const dateStr = todayISO();
    let existing = await findAttendance(employeeId, dateStr);

    // Shift malam (22:00–06:00) clock-out setelah tengah malam: cari absensi
    // hari sebelumnya yang masih terbuka dan belum melewati 16 jam.
    if (!existing) {
      const previous = await findAttendance(employeeId, wibDateOffset(-1));
      const openShift =
        previous &&
        !previous.clockOutAt &&
        Date.now() - new Date(previous.clockInAt).getTime() <= 16 * 60 * 60 * 1000;
      if (openShift) existing = previous;
    }

    if (!existing) {
      return { success: false, message: 'Belum ada data clock-in untuk hari ini.' };
    }
    if (existing.clockOutAt) {
      return { success: false, message: 'Anda sudah melakukan clock-out sebelumnya.' };
    }

    const view = await setClockOut(existing.id, serverTime, input.photoUrl);
    return {
      success: true,
      message: `Clock-out berhasil pada ${timeWib(view.clockOutAt!)} WIB. Terima kasih atas kerja kerasnya!`,
    };
  }
}

export const attendanceService = new AttendanceService();
