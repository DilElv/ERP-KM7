'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { signOut } from 'next-auth/react';
import { Badge, Button, Card, KpiCard, SectionHeader } from '@/components/ui';
import { Km7Logo } from '@/components/ui/km7-logo';
import { LiveCamera, type AttendanceCapture } from '@/components/attendance/live-camera';

interface ShiftView {
  date: string;
  startTime: string;
  endTime: string;
  notes?: string;
  updatedAt?: string;
}

interface HistoryView {
  id: string;
  attendanceDate: string;
  clockInAt: string;
  clockOutAt?: string;
  status: 'PRESENT' | 'LATE' | 'ABSENT';
  scheduleDispute?: boolean;
}

interface ActivityView {
  id: string;
  action: string;
  entity: string;
  createdAt: string;
}

interface ShiftNotice {
  date: string;
  startTime: string;
  endTime: string;
  notes: string;
  updatedAt: string;
}

interface BookingTask {
  id: string;
  code: string;
  date: string;
  startHour: number;
  endHour: number;
  field: string;
  fieldCode: string;
  customerName: string;
  customerPhoneMasked: string;
  bookingStatus: string;
  paymentStatus: string;
}

interface CheckinResult {
  code: string;
  customerName: string;
  customerPhoneMasked: string;
  field: string;
  fieldCode: string;
  startHour: number;
  endHour: number;
  bookingStatus: string;
  paymentStatus: string;
}

interface EmployeeView {
  id: string;
  nama: string;
  posisi: string;
  phone: string;
  status: string;
  shift: string;
}

interface AttendanceView {
  id: string;
  attendanceDate: string;
  clockInAt: string;
  clockOutAt?: string;
  photoUrl: string;
  status: 'PRESENT' | 'LATE' | 'ABSENT';
  scheduleDispute?: boolean;
}

interface ShiftChangeEvidence {
  id: string;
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
  createdAt: string;
}

interface ShiftEvidenceResponse {
  success: boolean;
  message?: string;
  evidence: ShiftChangeEvidence;
  ocr: { status: 'SUCCESS' | 'FAILED'; model?: string | null; error?: string | null };
  evaluation: {
    nameMatches: boolean | null;
    divisionMatches: boolean | null;
    dateMatches: boolean | null;
    hasProposedSchedule: boolean;
    proposedStartTime: string | null;
    proposedEndTime: string | null;
    proposedOff: boolean;
    warnings: string[];
  } | null;
  labels: { initial: string | null; effective: string | null };
  warnings: string[];
}

interface MeResponse {
  employee: EmployeeView;
  attendance: AttendanceView | null;
  shifts: ShiftView[];
  today: string;
  history: HistoryView[];
  notifications: ShiftNotice[];
  activity: ActivityView[];
  shiftChange: ShiftChangeEvidence | null;
  shiftLabels: { initial: string | null; effective: string | null };
}

type EmployeeTab = 'HOME' | 'ATTENDANCE' | 'TASKS' | 'SCHEDULE' | 'HISTORY' | 'ACTIVITY';

const EMPLOYEE_NAV: Array<{ id: EmployeeTab; label: string; short: string; icon: string }> = [
  { id: 'HOME', label: 'Ringkasan', short: 'Beranda', icon: 'space_dashboard' },
  { id: 'ATTENDANCE', label: 'Absensi', short: 'Absensi', icon: 'photo_camera' },
  { id: 'TASKS', label: 'Tugas Booking', short: 'Tugas', icon: 'fact_check' },
  { id: 'SCHEDULE', label: 'Jadwal Shift', short: 'Jadwal', icon: 'calendar_month' },
  { id: 'HISTORY', label: 'Riwayat Absensi', short: 'Riwayat', icon: 'history' },
  { id: 'ACTIVITY', label: 'Aktivitas Akun', short: 'Aktivitas', icon: 'manage_history' },
];

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
  });

const fmtDay = (dateStr: string) =>
  new Date(`${dateStr}T00:00:00.000Z`).toLocaleDateString('id-ID', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  });

const todayFull = () =>
  new Date().toLocaleDateString('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

/** Pratinjau file hasil capture; object URL selalu dibersihkan. */
function CapturePreview({ file, alt }: { file: File | null; alt: string }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!file) {
      setUrl('');
      return;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  if (!url) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} className="h-full w-full rounded-xl object-cover" />;
}

export default function EmployeePortalPage() {
  const [profile, setProfile] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notEmployee, setNotEmployee] = useState(false);

  const [checkInCapture, setCheckInCapture] = useState<AttendanceCapture | null>(null);
  const [checkOutCapture, setCheckOutCapture] = useState<AttendanceCapture | null>(null);
  const [cameraMode, setCameraMode] = useState<'CHECK-IN' | 'CHECK-OUT' | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [bookings, setBookings] = useState<BookingTask[]>([]);
  const [bookingNotice, setBookingNotice] = useState('');
  const [checkinCode, setCheckinCode] = useState('');
  const [checkin, setCheckin] = useState<CheckinResult | null>(null);
  const [checkinBusy, setCheckinBusy] = useState(false);
  const [dismissedNotices, setDismissedNotices] = useState<string[]>([]);
  const [activeView, setActiveView] = useState<EmployeeTab>('HOME');
  const [shiftPanelOpen, setShiftPanelOpen] = useState(false);
  const [shiftReason, setShiftReason] = useState('');
  const [shiftFile, setShiftFile] = useState<File | null>(null);
  const [shiftBusy, setShiftBusy] = useState(false);
  const [shiftError, setShiftError] = useState('');
  const [shiftResult, setShiftResult] = useState<ShiftEvidenceResponse | null>(null);
  const menuRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('km7-shift-notices') || '[]');
      if (Array.isArray(saved)) setDismissedNotices(saved.filter((item) => typeof item === 'string'));
    } catch {
      // localStorage opsional; abaikan bila tidak tersedia.
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [res, bookingRes] = await Promise.all([
        fetch('/api/v1/hris/me'),
        fetch('/api/v1/hris/me/bookings').catch(() => null),
      ]);
      const data = await res.json();
      if (res.status === 404) {
        setNotEmployee(true);
        return;
      }
      if (!data.success) {
        setError(data.message || 'Gagal memuat data karyawan.');
        return;
      }
      setProfile({
        employee: data.employee,
        attendance: data.attendance,
        shifts: data.shifts ?? [],
        today: data.today,
        history: data.history ?? [],
        notifications: data.notifications ?? [],
        activity: data.activity ?? [],
        shiftChange: data.shiftChange ?? null,
        shiftLabels: data.shiftLabels ?? { initial: null, effective: null },
      });
      if (bookingRes) {
        const bookingData = await bookingRes.json().catch(() => null);
        if (bookingData?.success) setBookings(bookingData.bookings ?? []);
      }
    } catch (err: any) {
      setError(`Gagal memuat data: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCapture = (capture: AttendanceCapture) => {
    if (cameraMode === 'CHECK-IN') {
      setCheckInCapture(capture);
      setMessage('Foto check-in siap. Waktu server, GPS, dan watermark sudah dibakar ke piksel.');
    } else if (cameraMode === 'CHECK-OUT') {
      setCheckOutCapture(capture);
      setMessage('Foto check-out siap. Capture dan waktu server terpisah dari check-in.');
    }
    setCameraMode(null);
  };

  const handleShiftEvidence = async (event: React.FormEvent) => {
    event.preventDefault();
    setShiftError('');
    if (!shiftFile) {
      setShiftError('Pilih screenshot WhatsApp terlebih dahulu.');
      return;
    }
    if (shiftReason.trim().length < 5) {
      setShiftError('Tulis alasan perubahan shift minimal 5 karakter.');
      return;
    }
    setShiftBusy(true);
    try {
      const form = new FormData();
      form.append('file', shiftFile);
      form.append('reason', shiftReason.trim());
      const response = await fetch('/api/v1/hris/shift-change', { method: 'POST', body: form });
      const data = await response.json();
      if (!data.success) {
        setShiftError(data.message || 'Gagal memproses bukti perubahan shift.');
        return;
      }
      setShiftResult(data as ShiftEvidenceResponse);
      setShiftPanelOpen(false);
      setShiftReason('');
      setShiftFile(null);
      await load();
    } catch (err: any) {
      setShiftError(`Gagal memproses bukti: ${err.message}`);
    } finally {
      setShiftBusy(false);
    }
  };

  const handleClockIn = async () => {
    if (!checkInCapture) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const form = new FormData();
      form.append('file', checkInCapture.file);
      const upRes = await fetch('/api/v1/uploads', { method: 'POST', body: form });
      const upData = await upRes.json();
      if (!upData.success) {
        setError(upData.message || 'Gagal mengunggah foto selfie.');
        return;
      }

      const shiftChangeId = shiftResult?.evidence.id || profile?.shiftChange?.id;
      const res = await fetch('/api/v1/hris/clock-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          photoUrl: upData.url,
          deviceTimestamp: checkInCapture.serverTimestamp,
          latitude: checkInCapture.latitude,
          longitude: checkInCapture.longitude,
          ...(shiftChangeId ? { shiftChangeId } : {}),
        }),
      });
      const data = await res.json();
      if (!data.success) {
        setError(data.message);
        return;
      }
      setMessage(data.message);
      setCheckInCapture(null);
      setShiftResult(null);
      await load();
    } catch (err: any) {
      setError(`Gagal clock-in: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleClockOut = async () => {
    if (!checkOutCapture) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const form = new FormData();
      form.append('file', checkOutCapture.file);
      const upRes = await fetch('/api/v1/uploads', { method: 'POST', body: form });
      const upData = await upRes.json();
      if (!upData.success) throw new Error(upData.message || 'Gagal mengunggah foto check-out.');
      const res = await fetch('/api/v1/hris/clock-out', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          photoUrl: upData.url,
          deviceTimestamp: checkOutCapture.serverTimestamp,
          latitude: checkOutCapture.latitude,
          longitude: checkOutCapture.longitude,
        }),
      });
      const data = await res.json();
      if (!data.success) {
        setError(data.message);
        return;
      }
      setMessage(data.message);
      setCheckOutCapture(null);
      await load();
    } catch (err: any) {
      setError(`Gagal clock-out: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleCheckin = async () => {
    const code = checkinCode.trim().toUpperCase();
    if (!code) {
      setBookingNotice('Masukkan kode booking pelanggan.');
      return;
    }
    setCheckinBusy(true);
    setBookingNotice('');
    setCheckin(null);
    try {
      const res = await fetch('/api/v1/hris/me/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (!data.success) {
        setBookingNotice(data.message || 'Check-in gagal.');
        return;
      }
      setCheckin(data.booking);
      setCheckinCode('');
      setBookingNotice(
        data.alreadyCheckedIn
          ? 'Pelanggan ini sudah pernah dikonfirmasi hari ini. Tidak ada perubahan pembayaran.'
          : 'Kedatangan pelanggan dicatat di audit log. Status pembayaran tidak diubah.'
      );
      await load();
    } catch (err: any) {
      setBookingNotice(`Check-in gagal: ${err.message}`);
    } finally {
      setCheckinBusy(false);
    }
  };

  const dismissNotice = (key: string) => {
    const next = [...new Set([...dismissedNotices, key])].slice(-100);
    setDismissedNotices(next);
    try {
      localStorage.setItem('km7-shift-notices', JSON.stringify(next));
    } catch {
      // localStorage opsional.
    }
  };

  const selectView = (view: EmployeeTab) => {
    menuRef.current?.close();
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const attendance = profile?.attendance ?? null;
  const todayShift = profile?.shifts.find((shift) => shift.date === profile?.today);
  const nextShift = profile?.shifts.find((shift) => shift.date > (profile?.today ?? ''));
  const todayBookings = bookings.filter((booking) => booking.date === profile?.today);
  const activeNotices = (profile?.notifications ?? []).filter(
    (notice) => !dismissedNotices.includes(`${notice.date}:${notice.updatedAt}`)
  );
  const attendanceLabel = !attendance
    ? 'Belum check-in'
    : attendance.clockOutAt
      ? 'Selesai bekerja'
      : 'Sedang bertugas';
  const shiftLabels = shiftResult?.labels ??
    profile?.shiftLabels ?? {
      initial: todayShift ? `${todayShift.startTime}–${todayShift.endTime} WIB` : null,
      effective: null,
    };

  return (
    <div className="km7-app-shell min-h-screen text-on-surface">
      {/* Sidebar desktop: menu karyawan dipisah per fungsi. */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-white/10 bg-[#173B5E] px-3 py-5 lg:flex">
        <Link href="/" className="flex items-center gap-3 rounded-2xl bg-[#102D49] px-3 py-3 text-white" title="Kembali ke website">
          <Km7Logo
            className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white/10"
            imageClassName="h-full w-full object-contain p-1"
            fallbackClassName="text-[22px] text-[#F5A623]"
          />
          <span className="min-w-0">
            <strong className="block text-base leading-tight tracking-tight">KM7</strong>
            <span className="block text-[9px] font-bold uppercase tracking-[0.16em] text-white/60">Portal Karyawan</span>
          </span>
        </Link>

        <nav className="mt-6 flex-1 space-y-1 overflow-y-auto pb-3" aria-label="Menu karyawan">
          <p className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-[0.15em] text-white/45">Menu Saya</p>
          {EMPLOYEE_NAV.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectView(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-bold transition ${
                  active ? 'bg-[#F5A623] text-[#102D49] shadow-[0_8px_20px_rgba(0,0,0,0.16)]' : 'text-white/70 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className={`material-symbols-outlined text-[20px] ${active ? 'text-[#102D49]' : ''}`}>{item.icon}</span>
                <span className="min-w-0 truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 pt-3">
          <div className="mb-2 flex items-center gap-2 px-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F5A623] text-[#102D49]">
              <span className="material-symbols-outlined text-[17px]">person</span>
            </span>
            <span className="min-w-0 text-xs">
              <strong className="block truncate text-white">{profile?.employee.nama || 'Karyawan'}</strong>
              <span className="block truncate text-white/50">{profile?.employee.posisi || 'Memuat…'}</span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: '/login' })}
            className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-white/60 transition hover:bg-white/10 hover:text-[#FFB4AB]"
          >
            <span className="material-symbols-outlined text-[19px]">logout</span>
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      <div className="lg:pl-64">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-[#E1EAE5] bg-white/[0.9] px-4 py-3 backdrop-blur-xl sm:px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <button type="button" className="h-11 w-11 shrink-0 rounded-lg border border-[#CBD5E1] text-[#173B5E] lg:hidden" aria-label="Buka menu karyawan" onClick={() => { if (!menuRef.current?.open) menuRef.current?.showModal(); }}><span className="material-symbols-outlined">menu</span></button>
          <Link href="/" className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#EEF3F8] lg:hidden" aria-label="Beranda KM7">
            <Km7Logo
              className="flex h-full w-full items-center justify-center"
              imageClassName="h-full w-full object-contain p-1"
              fallbackClassName="text-[#0B8A66]"
            />
          </Link>
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-2">
              <h1 className="truncate text-sm font-extrabold tracking-tight text-[#173B5E] sm:text-base">Portal Karyawan KM7</h1>
              <span className="hidden shrink-0 rounded-full bg-[#FFF3DC] px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#8A5A00] sm:inline-flex">
                Karyawan
              </span>
            </div>
            <p className="truncate text-xs text-on-surface-variant">
              {loading
                ? 'Memuat…'
                : profile
                ? `${profile.employee.nama} — ${profile.employee.posisi}`
                : 'Data karyawan tidak tersedia'}
            </p>
          </div>
        </div>

        <button
          onClick={() => signOut({ callbackUrl: '/login' })}
          aria-label="Keluar"
          title="Keluar"
          className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold text-on-surface-variant transition-colors hover:bg-error-container hover:text-error lg:hidden"
        >
          <span className="material-symbols-outlined text-sm">logout</span>
          <span className="hidden sm:inline">Keluar</span>
        </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
        <nav aria-label="Breadcrumb" className="text-xs text-muted">Karyawan / <strong>{EMPLOYEE_NAV.find(item => item.id === activeView)?.label}</strong></nav>
        {error && activeView !== 'ATTENDANCE' && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {notEmployee ? (
          <div className="km7-premium-card rounded-3xl p-6 text-sm text-on-surface-variant">
            Akun ini belum terhubung ke data karyawan. Hubungi admin untuk menautkan akun Anda.
          </div>
        ) : (
          <>
            {/* Mobile-first workspace: tindakan dan konteks harian selalu di atas. */}
            {activeView === 'HOME' && (
            <section className="space-y-4">
              <SectionHeader
                eyebrow="Ruang kerja hari ini"
                title={`Halo, ${profile?.employee.nama?.split(' ')[0] || 'Karyawan'}`}
                description="Cek shift, catat kehadiran, lalu lihat jadwal kerja berikutnya."
                icon="badge"
                action={<Badge tone={attendance ? 'success' : 'warning'}>{attendanceLabel}</Badge>}
              />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <KpiCard
                  label="Shift hari ini"
                  icon="schedule"
                  tone="emerald"
                  value={todayShift ? `${todayShift.startTime}–${todayShift.endTime}` : 'Belum dijadwalkan'}
                  hint={
                    profile?.shiftChange
                      ? `Usulan dari bukti: ${
                          profile.shiftChange.isOff
                            ? 'OFF'
                            : profile.shiftChange.newStartTime && profile.shiftChange.newEndTime
                              ? `${profile.shiftChange.newStartTime}–${profile.shiftChange.newEndTime}`
                              : 'tidak terbaca'
                        } · belum diverifikasi`
                      : todayShift?.notes || profile?.employee.shift || 'Hubungi admin bila jadwal belum tersedia.'
                  }
                />
                <KpiCard
                  label="Status kehadiran"
                  icon={attendance?.clockOutAt ? 'check_circle' : attendance ? 'verified' : 'photo_camera'}
                  tone={attendance?.clockOutAt ? 'sky' : attendance ? 'forest' : 'amber'}
                  value={attendanceLabel}
                  hint={
                    attendance
                      ? `Masuk ${fmtTime(attendance.clockInAt)} WIB${
                          attendance.clockOutAt ? ` · Pulang ${fmtTime(attendance.clockOutAt)} WIB` : ''
                        }${attendance.scheduleDispute ? ' · menunggu tinjauan shift' : ''}`
                      : 'Kamera live dengan watermark server, GPS, dan shift.'
                  }
                />
                <KpiCard
                  label="Shift berikutnya"
                  icon="calendar_month"
                  tone="slate"
                  value={nextShift ? `${nextShift.startTime}–${nextShift.endTime}` : 'Belum ada'}
                  hint={nextShift ? `${fmtDay(nextShift.date)} · ${nextShift.notes || 'Shift kerja'}` : 'Jadwal terbaru akan tampil otomatis di sini.'}
                />
              </div>
              {activeNotices.length > 0 && (
                <Card className="space-y-3 border-brand-emerald/30 p-4">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[#0B8A66]">notifications_active</span>
                    <div>
                      <p className="text-sm font-extrabold text-ink">Perubahan shift terbaru</p>
                      <p className="text-xs text-muted">Jadwal dibuat atau diubah dalam 7 hari terakhir.</p>
                    </div>
                  </div>
                  <ul className="space-y-2">
                    {activeNotices.map((notice) => {
                      const key = `${notice.date}:${notice.updatedAt}`;
                      return (
                        <li key={key} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-container/50 p-3 text-xs">
                          <span><strong>{fmtDay(notice.date)}</strong> · {notice.startTime}–{notice.endTime}{notice.notes ? ` · ${notice.notes}` : ''}</span>
                          <button onClick={() => dismissNotice(key)} className="rounded-lg border border-line px-2 py-1 text-[11px] font-bold">Tandai dibaca</button>
                        </li>
                      );
                    })}
                  </ul>
                </Card>
              )}
              {!attendance && <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm font-extrabold text-ink">Mulai aktivitas dengan check-in</p><p className="mt-0.5 text-xs text-muted">Gunakan kamera perangkat; foto akan diberi watermark waktu server dan ID karyawan.</p></div><Button onClick={() => selectView('ATTENDANCE')}><span className="material-symbols-outlined text-[18px]">photo_camera</span>Check-in sekarang</Button></Card>}
            </section>
            )}

            {/* SECTION 1: PRESENSI / ATTENDANCE */}
            {activeView === 'ATTENDANCE' && (
            <div id="attendance-workspace" className="km7-premium-card scroll-mt-24 space-y-5 rounded-3xl p-5 sm:p-7">
              <div className="flex flex-col gap-3 border-b border-[#E3ECE6] pb-5 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="km7-eyebrow">Kehadiran hari ini</p>
                  <h2 className="mt-1 flex items-center gap-2 text-lg font-extrabold tracking-[-0.03em] text-[#10231B] sm:text-xl">
                    <span className="material-symbols-outlined text-[#0B8A66]">photo_camera</span>
                    <span>Absensi Kehadiran Hari Ini</span>
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
                    Kamera live dengan watermark permanen: waktu server, GPS aktual, nama, ID, dan shift.
                  </p>
                </div>
                <div className="sm:text-right">
                  <span className="block font-mono text-xs font-bold text-[#0B8A66]">{todayFull()}</span>
                  <span className="text-[10px] text-on-surface-variant">Zona Waktu: WIB (Server Synced)</span>
                </div>
              </div>

              {error && <p role="alert" className="text-xs text-error">{error}</p>}
              {message && <p role="status" className="text-xs text-secondary">{message}</p>}

              {/* Perubahan shift mendadak: bukti akan di-OCR tetapi tidak mengubah jadwal resmi. */}
              {!attendance && (
                <div className="rounded-2xl border border-[#F5D9A6] bg-[#FFF9ED] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF0D1] text-[#8A5A00]">
                        <span className="material-symbols-outlined">swap_horiz</span>
                      </span>
                      <div>
                        <p className="text-sm font-extrabold text-[#5C4300]">Ada perubahan shift mendadak?</p>
                        <p className="mt-1 max-w-xl text-xs leading-relaxed text-[#7A6225]">
                          Unggah screenshot WhatsApp berisi instruksi shift. OCR mengekstrak data untuk
                          ditinjau admin; jadwal resmi tidak berubah otomatis.
                        </p>
                      </div>
                    </div>
                    {!shiftResult && (
                      <button
                        type="button"
                        onClick={() => setShiftPanelOpen((value) => !value)}
                        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#D7B36B] bg-white px-4 text-xs font-bold text-[#7A5200] transition hover:bg-[#FFF3DB]"
                      >
                        <span className="material-symbols-outlined text-[18px]">upload_file</span>
                        {shiftPanelOpen ? 'Tutup form' : 'Unggah bukti'}
                      </button>
                    )}
                  </div>

                  {shiftPanelOpen && !shiftResult && (
                    <form onSubmit={handleShiftEvidence} className="mt-4 space-y-3 border-t border-[#EBD6AE] pt-4">
                      <label className="block text-xs font-bold text-[#5C4300]">
                        Screenshot WhatsApp
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(event) => setShiftFile(event.target.files?.[0] ?? null)}
                          className="mt-1 block min-h-11 w-full rounded-xl border border-[#D7B36B] bg-white px-3 py-2 text-xs font-medium text-[#5C4300] file:mr-3 file:rounded-lg file:border-0 file:bg-[#FFF0D1] file:px-3 file:py-1.5 file:text-[11px] file:font-bold file:text-[#7A5200]"
                        />
                      </label>
                      <p className="text-[11px] text-[#7A6225]">JPG, PNG, atau WEBP. Maksimal 5 MB.</p>
                      <label className="block text-xs font-bold text-[#5C4300]">
                        Alasan perubahan
                        <textarea
                          value={shiftReason}
                          onChange={(event) => setShiftReason(event.target.value)}
                          rows={3}
                          maxLength={500}
                          placeholder="Contoh: Admin meminta saya masuk lebih siang karena ada perubahan jadwal."
                          className="mt-1 block w-full rounded-xl border border-[#D7B36B] bg-white px-3 py-2 text-xs font-medium text-[#5C4300] outline-none focus:border-[#B8860B] focus:ring-2 focus:ring-[#B8860B]/20"
                        />
                      </label>
                      {shiftError && <p role="alert" className="text-xs text-error">{shiftError}</p>}
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="submit"
                          disabled={shiftBusy || !shiftFile || shiftReason.trim().length < 5}
                          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#8A5A00] px-4 text-xs font-bold text-white transition hover:bg-[#6E4800] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <span className="material-symbols-outlined text-[18px]">{shiftBusy ? 'hourglass_top' : 'document_scanner'}</span>
                          {shiftBusy ? 'Memproses OCR…' : 'Proses OCR bukti'}
                        </button>
                        <span className="self-center text-[10px] text-[#7A6225]">Bukti belum diautentikasi secara kriptografis.</span>
                      </div>
                    </form>
                  )}

                  {shiftResult && (
                    <div className="mt-4 space-y-3 border-t border-[#EBD6AE] pt-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide ${shiftResult.ocr.status === 'SUCCESS' ? 'bg-[#E8F7F1] text-[#0B6B50]' : 'bg-red-100 text-red-800'}`}>
                          {shiftResult.ocr.status === 'SUCCESS' ? 'OCR selesai' : 'OCR gagal'}
                        </span>
                        <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-[#7A6225]">
                          Bukti belum diautentikasi
                        </span>
                        <a href={shiftResult.evidence.screenshotUrl} target="_blank" rel="noreferrer" className="text-[11px] font-bold text-[#7A5200] underline">
                          Lihat screenshot
                        </a>
                      </div>

                      {shiftResult.ocr.status === 'SUCCESS' ? (
                        <dl className="grid gap-2 sm:grid-cols-2">
                          {[
                            ['Nama terdeteksi', shiftResult.evidence.detectedName || '—'],
                            ['Divisi', shiftResult.evidence.detectedDivision || '—'],
                            ['Tanggal terlihat', shiftResult.evidence.detectedDate || shiftResult.evidence.dateText || '—'],
                            ['Waktu pesan', shiftResult.evidence.messageTime ? `${shiftResult.evidence.messageTime} WIB` : '—'],
                            ['Jam kerja baru', shiftResult.evidence.isOff ? 'OFF / libur' : shiftResult.evidence.newStartTime && shiftResult.evidence.newEndTime ? `${shiftResult.evidence.newStartTime}–${shiftResult.evidence.newEndTime} WIB` : 'Tidak terbaca'],
                            ['Kode shift terlihat', shiftResult.evidence.existingShiftCode || '—'],
                          ].map(([label, value]) => (
                            <div key={label} className="rounded-xl bg-white px-3 py-2">
                              <dt className="text-[10px] font-bold uppercase tracking-wide text-[#8A7440]">{label}</dt>
                              <dd className="mt-0.5 text-xs font-semibold text-[#3F3200]">{value}</dd>
                            </div>
                          ))}
                        </dl>
                      ) : (
                        <p className="text-xs leading-relaxed text-[#7A6225]">
                          {shiftResult.ocr.error || 'Screenshot tidak dapat dibaca otomatis.'} Bukti tetap
                          tersimpan; Anda boleh mencoba OCR ulang atau langsung melanjutkan absensi.
                        </p>
                      )}

                      {shiftResult.warnings.length > 0 && (
                        <ul className="space-y-1 rounded-xl bg-white/70 p-3 text-[11px] leading-relaxed text-[#6B571F]">
                          {shiftResult.warnings.map((warning) => (
                            <li key={warning} className="flex gap-2">
                              <span className="material-symbols-outlined mt-0.5 text-[14px]">info</span>
                              <span>{warning}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setCameraMode('CHECK-IN')}
                          disabled={shiftBusy}
                          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0B8A66] px-4 text-xs font-bold text-white transition hover:bg-[#087354] disabled:opacity-50"
                        >
                          <span className="material-symbols-outlined text-[18px]">photo_camera</span>
                          Lanjut ke Kamera Check-in
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShiftResult(null);
                            setShiftPanelOpen(true);
                          }}
                          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#D7B36B] bg-white px-4 text-xs font-bold text-[#7A5200] transition hover:bg-[#FFF3DB]"
                        >
                          <span className="material-symbols-outlined text-[18px]">refresh</span>
                          Coba OCR ulang
                        </button>
                        <span className="self-center text-[10px] text-[#7A6225]">
                          Jadwal resmi tetap mengikuti data admin sampai ditinjau.
                        </span>
                      </div>
                    </div>
                  )}

                  {profile?.shiftChange && !shiftResult && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-white/70 px-3 py-2 text-[11px] text-[#6B571F]">
                      <span className="material-symbols-outlined text-[16px]">fact_check</span>
                      <span>
                        Bukti hari ini sudah tersimpan (OCR {profile.shiftChange.ocrStatus.toLowerCase()},
                        tinjauan {profile.shiftChange.reviewStatus.toLowerCase()}).
                      </span>
                      <a href={profile.shiftChange.screenshotUrl} target="_blank" rel="noreferrer" className="font-bold underline">Lihat</a>
                    </div>
                  )}
                </div>
              )}

              {!attendance ? (
                <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-2">
                  <div className="relative flex h-64 flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-outline-variant/30 bg-surface-container p-6">
                    {checkInCapture ? (
                      <>
                        <CapturePreview file={checkInCapture.file} alt="Pratinjau foto check-in" />
                        <span className="absolute bottom-3 left-3 rounded-md bg-[#08150D]/85 px-2 py-1 text-[10px] font-bold text-white backdrop-blur-sm">
                          Watermark server + GPS tertanam permanen
                        </span>
                      </>
                    ) : (
                      <div className="space-y-2 text-center">
                        <span className="material-symbols-outlined text-4xl text-on-surface-variant">videocam</span>
                        <p className="text-xs text-on-surface-variant">Kamera live siap dengan overlay watermark</p>
                        <p className="text-[10px] text-on-surface-variant">Waktu server · GPS aktual · nama · shift</p>
                      </div>
                    )}
                  </div>

                  <div className="space-y-4">
                    {checkInCapture ? (
                      <div className="space-y-1 rounded-xl bg-surface-container p-3 text-xs">
                        <div className="flex justify-between text-on-surface-variant">
                          <span>Waktu server:</span>
                          <span className="font-semibold text-secondary">{fmtTime(checkInCapture.serverTimestamp)} WIB</span>
                        </div>
                        <div className="flex justify-between text-on-surface-variant">
                          <span>GPS:</span>
                          <span className="max-w-[60%] truncate text-right font-medium text-on-surface">
                            {checkInCapture.latitude.toFixed(5)}, {checkInCapture.longitude.toFixed(5)}
                          </span>
                        </div>
                        <div className="flex justify-between text-on-surface-variant">
                          <span>Ukuran foto:</span>
                          <span className="font-medium text-on-surface">{Math.round(checkInCapture.file.size / 1024)} KB · siap diunggah</span>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs leading-relaxed text-on-surface-variant">
                        Tekan tombol kamera. Pastikan izin kamera dan lokasi aktif. Watermark akan tampil
                        sebelum capture dan dibakar ke file foto.
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setCameraMode('CHECK-IN')}
                      disabled={busy}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-outline-variant/20 bg-surface-container py-3 text-xs font-bold text-on-surface shadow-sm transition-all hover:bg-surface-container-high disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined text-[18px]">add_a_photo</span>
                      <span>{checkInCapture ? 'Ambil Ulang Check-in' : profile?.shiftChange ? 'Buka Kamera Check-in (dengan bukti shift)' : 'Buka Kamera Check-in'}</span>
                    </button>

                    <button
                      onClick={handleClockIn}
                      disabled={!checkInCapture || busy}
                      className={`flex w-full items-center justify-center gap-2 rounded-xl py-3 text-xs font-bold shadow-md transition-all ${
                        checkInCapture && !busy
                          ? 'cursor-pointer bg-secondary text-on-secondary hover:bg-secondary/90'
                          : 'cursor-not-allowed bg-surface-container text-on-surface-variant/40'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[18px]">check_circle</span>
                      <span>{busy ? 'Mengirim…' : 'KIRIM PRESENSI CLOCK-IN'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4 rounded-2xl border border-secondary/30 bg-secondary-container/20 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-secondary">verified</span>
                      <div>
                        <h3 className="text-sm font-bold text-secondary">Presensi Masuk Tercatat</h3>
                        <p className="text-xs text-on-surface-variant">Waktu: {fmtTime(attendance.clockInAt)} WIB</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {attendance.scheduleDispute && (
                        <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-extrabold uppercase text-amber-800">
                          Jadwal disengketakan
                        </span>
                      )}
                      <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-bold uppercase text-on-secondary">
                        {attendance.status === 'LATE' ? 'Terlambat' : 'Tepat Waktu'}
                      </span>
                    </div>
                  </div>

                  {attendance.scheduleDispute && (
                    <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
                      Bukti perubahan shift sudah dilampirkan. Status terlambat belum difinalkan sampai
                      admin meninjau bukti; jadwal resmi tidak berubah otomatis.
                    </p>
                  )}

                  {!attendance.clockOutAt ? (
                    <div className="grid gap-4 border-t border-secondary/20 pt-4 md:grid-cols-[180px_1fr]">
                      <div className="relative flex h-36 items-center justify-center overflow-hidden rounded-xl border border-dashed border-outline-variant/40 bg-surface-container">
                        {checkOutCapture ? (
                          <CapturePreview file={checkOutCapture.file} alt="Pratinjau foto check-out" />
                        ) : (
                          <div className="text-center text-on-surface-variant">
                            <span className="material-symbols-outlined text-3xl">photo_camera</span>
                            <p className="mt-1 text-[10px]">Capture check-out terpisah</p>
                          </div>
                        )}
                        {checkOutCapture && <span className="absolute bottom-2 left-2 rounded bg-[#08150D]/85 px-1.5 py-1 text-[9px] font-bold text-white">Watermark permanen</span>}
                      </div>
                      <div className="flex flex-col justify-center gap-2">
                        <p className="text-xs leading-relaxed text-on-surface-variant">
                          Ambil capture check-out baru. Waktu server, GPS, dan watermark check-out tidak
                          memakai ulang foto check-in.
                        </p>
                        {checkOutCapture && (
                          <p className="text-[11px] text-on-surface-variant">
                            Waktu capture: <strong className="text-on-surface">{fmtTime(checkOutCapture.serverTimestamp)} WIB</strong>
                          </p>
                        )}
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setCameraMode('CHECK-OUT')}
                            disabled={busy}
                            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-outline-variant bg-white px-4 text-xs font-bold text-on-surface disabled:opacity-50"
                          >
                            <span className="material-symbols-outlined text-[18px]">add_a_photo</span>
                            {checkOutCapture ? 'Ambil Ulang Check-Out' : 'Buka Kamera Check-Out'}
                          </button>
                          <button
                            onClick={handleClockOut}
                            disabled={!checkOutCapture || busy}
                            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-tertiary-container px-4 text-xs font-bold text-on-tertiary-container transition hover:bg-tertiary hover:text-on-tertiary disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <span className="material-symbols-outlined text-[18px]">logout</span>
                            {busy ? 'Memproses…' : 'Kirim Clock-Out'}
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-surface-container p-3 text-xs text-on-surface-variant">
                      Clock-Out tercatat pada <strong className="text-on-surface">{fmtTime(attendance.clockOutAt)} WIB</strong>.
                      Terima kasih atas dedikasi Anda hari ini!
                    </div>
                  )}
                </div>
              )}
            </div>
            )}

            {/* SECTION: TUGAS BOOKING & CHECK-IN PELANGGAN */}
            {activeView === 'TASKS' && (
            <div className="km7-premium-card rounded-3xl p-5 sm:p-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3ECE6] pb-4">
                <div>
                  <p className="km7-eyebrow">Operasional lapangan</p>
                  <h2 className="mt-1 flex items-center gap-2 text-lg font-extrabold tracking-[-0.03em] text-[#10231B]">
                    <span className="material-symbols-outlined text-[#0B8A66]">fact_check</span>
                    <span>Tugas Booking Hari Ini</span>
                  </h2>
                  <p className="text-xs text-on-surface-variant">Nama pelanggan, lapangan, jam, dan status pembayaran. Nominal tidak ditampilkan.</p>
                </div>
                <span className="rounded bg-surface-container px-2.5 py-1 text-xs font-medium text-on-surface-variant">{bookings.length} booking · 7 hari</span>
              </div>
              {todayBookings.length === 0 ? (
                <p className="text-xs text-on-surface-variant">Belum ada booking terjadwal hari ini.</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {todayBookings.map((booking) => (
                    <div key={booking.id} className="rounded-xl border border-outline-variant/20 bg-surface-container p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-sm text-on-surface">{booking.customerName}</strong>
                        <Badge tone={booking.paymentStatus === 'PAID' ? 'success' : 'warning'}>{booking.paymentStatus}</Badge>
                      </div>
                      <p className="mt-1 text-on-surface-variant">{booking.field} · {String(booking.startHour).padStart(2, '0')}:00–{String(booking.endHour).padStart(2, '0')}:00</p>
                      <p className="mt-1 font-mono text-[11px] text-on-surface-variant">{booking.code} · {booking.customerPhoneMasked}</p>
                    </div>
                  ))}
                </div>
              )}
              <div className="rounded-xl border border-outline-variant/20 p-3">
                <p className="text-xs font-bold text-on-surface">Konfirmasi kedatangan pelanggan</p>
                <p className="mt-1 text-[11px] text-on-surface-variant">Masukkan kode booking hari ini. Konfirmasi hanya dicatat di audit log dan tidak mengubah pembayaran.</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <input
                    aria-label="Kode booking pelanggan"
                    value={checkinCode}
                    onChange={(event) => setCheckinCode(event.target.value.toUpperCase())}
                    placeholder="KM7-YYYYMMDD-XXXXX"
                    className="min-h-11 min-w-0 flex-1 rounded-xl border border-outline-variant bg-white px-3 text-xs font-mono outline-none focus:border-brand-emerald"
                  />
                  <Button disabled={checkinBusy || !checkinCode.trim()} onClick={() => void handleCheckin()}>
                    {checkinBusy ? 'Memeriksa…' : 'Konfirmasi check-in'}
                  </Button>
                </div>
                {bookingNotice && <p role="status" className="mt-2 text-xs text-on-surface-variant">{bookingNotice}</p>}
                {checkin && (
                  <div className="mt-3 rounded-xl bg-[#E8F7F1] p-3 text-xs text-[#10231B]">
                    <p className="font-extrabold">{checkin.customerName} · {checkin.field}</p>
                    <p className="mt-1">{String(checkin.startHour).padStart(2, '0')}:00–{String(checkin.endHour).padStart(2, '0')}:00 · {checkin.customerPhoneMasked}</p>
                    <p className="mt-1 font-mono text-[11px]">{checkin.code} · Booking {checkin.bookingStatus} · Pembayaran {checkin.paymentStatus}</p>
                  </div>
                )}
              </div>
            </div>
            )}

            {/* SECTION 2: JADWAL SHIFT (READ-ONLY) */}
            {activeView === 'SCHEDULE' && (
            <div className="km7-premium-card rounded-3xl p-5 sm:p-7 space-y-4">
              <div className="flex flex-col gap-2 border-b border-[#E3ECE6] pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="km7-eyebrow">Rencana kerja</p><h2 className="mt-1 flex items-center gap-2 text-lg font-extrabold tracking-[-0.03em] text-[#10231B]">
                    <span className="material-symbols-outlined text-[#0B8A66]">calendar_month</span>
                    <span>Jadwal Shift 14 Hari (Read-Only)</span>
                  </h2>
                  <p className="text-xs text-on-surface-variant">
                    Ditetapkan oleh Manajemen PT Manasya Anugerah Sejahtera
                  </p>
                </div>
                <span className="text-xs px-2.5 py-1 rounded bg-surface-container font-medium text-on-surface-variant">
                  Shift saat ini: {profile?.employee.shift || '—'}
                </span>
              </div>

              {profile && profile.shifts.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                  {profile.shifts.map((s) => {
                    const isToday = s.date === profile.today;
                    return (
                      <div
                        key={s.date}
                        className={`p-3.5 rounded-xl space-y-1 border ${
                          isToday
                            ? 'bg-secondary-container/20 border-secondary/40'
                            : 'bg-surface-container border-outline-variant/15'
                        }`}
                      >
                        <span
                          className={`text-[11px] font-bold uppercase ${
                            isToday ? 'text-secondary' : 'text-on-surface-variant'
                          }`}
                        >
                          {isToday ? 'Hari Ini' : fmtDay(s.date)}
                        </span>
                        <p className="font-bold text-sm text-on-surface">
                          {s.startTime} - {s.endTime}
                        </p>
                        <p className="text-xs text-on-surface-variant">{s.notes || 'Shift kerja'}</p>
                        {isToday && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-secondary text-on-secondary font-bold inline-block mt-1">
                            Aktif Sekarang
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-on-surface-variant">Belum ada jadwal shift untuk Anda.</p>
              )}
            </div>
            )}

            {/* SECTION 3: RIWAYAT ABSENSI PRIBADI */}
            {activeView === 'HISTORY' && (
            <div className="km7-premium-card rounded-3xl p-5 sm:p-7 space-y-4">
              <div className="border-b border-[#E3ECE6] pb-4">
                <p className="km7-eyebrow">Arsip pribadi</p>
                <h2 className="mt-1 flex items-center gap-2 text-lg font-extrabold tracking-[-0.03em] text-[#10231B]">
                  <span className="material-symbols-outlined text-[#0B8A66]">history</span>
                  <span>Riwayat Absensi 30 Hari</span>
                </h2>
                <p className="text-xs text-on-surface-variant">Hanya absensi milik akun Anda. Data diambil dari tabel attendance.</p>
              </div>
              {(profile?.history ?? []).length === 0 ? (
                <p className="text-xs text-on-surface-variant">Belum ada riwayat absensi.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-left text-xs">
                    <thead className="text-[10px] uppercase tracking-wide text-on-surface-variant">
                      <tr><th className="p-2">Tanggal</th><th className="p-2">Masuk</th><th className="p-2">Pulang</th><th className="p-2">Status</th></tr>
                    </thead>
                    <tbody>
                      {(profile?.history ?? []).map((row) => (
                        <tr key={row.id} className="border-t border-line/60">
                          <td className="p-2 font-semibold">{fmtDay(row.attendanceDate)}</td>
                          <td className="p-2">{fmtTime(row.clockInAt)} WIB</td>
                          <td className="p-2">{row.clockOutAt ? `${fmtTime(row.clockOutAt)} WIB` : '—'}</td>
                          <td className="p-2">
                            <div className="flex flex-wrap gap-1">
                              <Badge tone={row.status === 'LATE' ? 'warning' : 'success'}>{row.status === 'LATE' ? 'Terlambat' : row.status === 'ABSENT' ? 'Tidak hadir' : 'Tepat waktu'}</Badge>
                              {row.scheduleDispute && <Badge tone="warning">Jadwal disengketakan</Badge>}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            )}

            {/* SECTION 4: AKTIVITAS AKUN SENDIRI */}
            {activeView === 'ACTIVITY' && (
            <div className="km7-premium-card rounded-3xl p-5 sm:p-7 space-y-3">
              <div>
                <p className="km7-eyebrow">Jejak aktivitas</p>
                <h2 className="mt-1 flex items-center gap-2 text-lg font-extrabold tracking-[-0.03em] text-[#10231B]">
                  <span className="material-symbols-outlined text-[#0B8A66]">manage_history</span>
                  <span>Aktivitas Akun Terbaru</span>
                </h2>
                <p className="text-xs text-on-surface-variant">15 aktivitas terakhir yang dilakukan akun Anda, dari audit log.</p>
              </div>
              {(profile?.activity ?? []).length === 0 ? (
                <p className="text-xs text-on-surface-variant">Belum ada aktivitas tercatat.</p>
              ) : (
                <ul className="space-y-2">
                  {(profile?.activity ?? []).map((row) => (
                    <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line/60 px-3 py-2 text-xs">
                      <span><strong>{row.action.replaceAll('_', ' ')}</strong> · {row.entity}</span>
                      <span className="text-on-surface-variant">{new Date(row.createdAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            )}
          </>
        )}
      </main>
      </div>

      {/* Mobile/tablet: drawer kiri agar semua menu terbaca tanpa terpotong. */}
      <dialog ref={menuRef} className="erp-employee-drawer" aria-label="Menu karyawan" onClick={event => { if (event.target === event.currentTarget) menuRef.current?.close(); }}>
      <div className="flex items-center justify-between p-3 text-white"><strong>KM7 · Karyawan</strong><button type="button" className="h-11 w-11" aria-label="Tutup menu" onClick={() => menuRef.current?.close()}>×</button></div>
      <nav
        className="space-y-2 p-3"
        aria-label="Menu karyawan"
      >
        {EMPLOYEE_NAV.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectView(item.id)}
              aria-current={active ? 'page' : undefined}
              aria-label={item.label}
              className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-bold transition ${
                active ? 'bg-[#F5A623] text-[#102D49]' : 'text-white'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
      </dialog>

      {/* Kamera live: check-in dan check-out memakai instance terpisah. */}
      {cameraMode && profile && (
        <LiveCamera
          type={cameraMode}
          employeeName={profile.employee.nama}
          employeeId={profile.employee.id}
          initialShift={shiftLabels.initial}
          effectiveShift={shiftLabels.effective}
          busy={busy}
          onCapture={handleCapture}
          onClose={() => setCameraMode(null)}
        />
      )}
    </div>
  );
}
