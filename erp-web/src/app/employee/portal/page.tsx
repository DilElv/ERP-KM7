'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { signOut } from 'next-auth/react';
import { Badge, Button, Card, KpiCard, SectionHeader } from '@/components/ui';
import { Km7Logo } from '@/components/ui/km7-logo';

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
}

interface MeResponse {
  employee: EmployeeView;
  attendance: AttendanceView | null;
  shifts: ShiftView[];
  today: string;
  history: HistoryView[];
  notifications: ShiftNotice[];
  activity: ActivityView[];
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

/** Menanamkan metadata absensi ke pixel gambar sebelum foto diunggah. */
async function stampAttendancePhoto(
  file: File,
  type: 'CHECK-IN' | 'CHECK-OUT',
  serverTimestamp: string,
  employeeId: string
): Promise<File> {
  const sourceUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('Foto tidak dapat diproses.'));
      element.src = sourceUrl;
    });

    const maxWidth = 1600;
    const scale = Math.min(1, maxWidth / image.naturalWidth);
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas tidak tersedia.');
    context.drawImage(image, 0, 0, width, height);

    const now = new Date(serverTimestamp);
    const dateLabel = now.toLocaleDateString('id-ID', {
      timeZone: 'Asia/Jakarta',
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
    const timeLabel = now.toLocaleTimeString('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const pad = Math.max(18, Math.round(width * 0.025));
    const barHeight = Math.max(92, Math.round(height * 0.16));
    const titleSize = Math.max(15, Math.round(width * 0.026));
    const detailSize = Math.max(13, Math.round(width * 0.021));

    const gradient = context.createLinearGradient(0, height - barHeight, 0, height);
    gradient.addColorStop(0, 'rgba(3, 18, 9, 0.05)');
    gradient.addColorStop(0.3, 'rgba(3, 18, 9, 0.86)');
    gradient.addColorStop(1, 'rgba(3, 18, 9, 0.94)');
    context.fillStyle = gradient;
    context.fillRect(0, height - barHeight, width, barHeight);
    context.fillStyle = '#B4E884';
    context.fillRect(pad, height - barHeight + pad, Math.max(42, Math.round(width * 0.075)), 4);
    context.fillStyle = '#FFFFFF';
    context.font = `700 ${titleSize}px Arial, sans-serif`;
    context.fillText(`KM7 MINISOCCER · ${type}`, pad, height - barHeight + pad + titleSize + 12);
    context.fillStyle = 'rgba(255,255,255,0.88)';
    context.font = `600 ${detailSize}px Arial, sans-serif`;
    context.fillText(`${dateLabel} · ${timeLabel} WIB · ID: ${employeeId}`, pad, height - pad - 4);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    if (!blob) throw new Error('Gagal membuat watermark foto.');
    return new File([blob], `absensi-km7-${now.getTime()}.jpg`, { type: 'image/jpeg' });
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}

export default function EmployeePortalPage() {
  const [profile, setProfile] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notEmployee, setNotEmployee] = useState(false);

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoSelected, setPhotoSelected] = useState<string | null>(null);
  const [photoTimestamp, setPhotoTimestamp] = useState<string | null>(null);
  const [clockOutFile, setClockOutFile] = useState<File | null>(null);
  const [clockOutSelected, setClockOutSelected] = useState<string | null>(null);
  const [clockOutTimestamp, setClockOutTimestamp] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const clockOutInputRef = useRef<HTMLInputElement | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [bookings, setBookings] = useState<BookingTask[]>([]);
  const [bookingNotice, setBookingNotice] = useState('');
  const [checkinCode, setCheckinCode] = useState('');
  const [checkin, setCheckin] = useState<CheckinResult | null>(null);
  const [checkinBusy, setCheckinBusy] = useState(false);
  const [dismissedNotices, setDismissedNotices] = useState<string[]>([]);
  const [activeView, setActiveView] = useState<EmployeeTab>('HOME');

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('km7-shift-notices') || '[]');
      if (Array.isArray(saved)) setDismissedNotices(saved.filter((item) => typeof item === 'string'));
    } catch {
      // localStorage opsional; abaikan bila tidak tersedia.
    }
  }, []);

  /** Ambil koordinat GPS (dipakai validasi geofence server). */
  const getPosition = () =>
    new Promise<{ latitude: number; longitude: number } | null>((resolve) => {
      if (!navigator.geolocation) return resolve(null);
      navigator.geolocation.getCurrentPosition(
        (position) => resolve({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 8_000, maximumAge: 30_000 }
      );
    });

  /**
   * Deteksi wajah best-effort memakai FaceDetector API (Chromium).
   * Bila API tidak tersedia, absensi tetap dapat dilakukan (tidak semua
   * browser/HP mendukung). Ini bukan anti-spoofing penuh.
   */
  const detectFace = async (file: File): Promise<'OK' | 'NO_FACE' | 'UNSUPPORTED'> => {
    const Detector = (window as unknown as { FaceDetector?: new (opts?: unknown) => { detect: (source: unknown) => Promise<unknown[]> } }).FaceDetector;
    if (!Detector) return 'UNSUPPORTED';
    try {
      const bitmap = await createImageBitmap(file);
      const faces = await new Detector({ fastMode: true, maxDetectedFaces: 1 }).detect(bitmap);
      bitmap.close?.();
      return faces.length > 0 ? 'OK' : 'NO_FACE';
    } catch {
      return 'UNSUPPORTED';
    }
  };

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

  // Buka kamera / pemilih berkas untuk selfie.
  const handleTakeSelfie = () => {
    fileInputRef.current?.click();
  };

  // Pilih berkas foto → validasi + tampilkan pratinjau.
  const getServerTimestamp = async () => {
    const res = await fetch('/api/v1/hris/time', { cache: 'no-store' });
    const data = await res.json();
    if (!data.success || !data.serverTime) throw new Error(data.message || 'Waktu server tidak tersedia.');
    return String(data.serverTime);
  };

  const handlePhotoChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    type: 'CHECK-IN' | 'CHECK-OUT'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // agar berkas yang sama bisa dipilih ulang
    if (!file) return;

    setError('');
    setMessage('');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Format foto harus JPG, PNG, atau WEBP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Ukuran foto maksimal 5 MB.');
      return;
    }

    try {
      setBusy(true);
      if (!profile?.employee.id) throw new Error('Profil karyawan belum tersedia.');
      const face = await detectFace(file);
      if (face === 'NO_FACE') {
        setError('Wajah tidak terdeteksi. Pastikan hanya satu wajah terlihat jelas dan pencahayaan cukup.');
        return;
      }
      if (face === 'UNSUPPORTED') {
        setMessage('Browser ini belum mendukung deteksi wajah otomatis. Foto tetap diverifikasi manual oleh admin.');
      }
      const serverTimestamp = await getServerTimestamp();
      const stamped = await stampAttendancePhoto(file, type, serverTimestamp, profile.employee.id);
      if (type === 'CHECK-IN') {
        setPhotoFile(stamped);
        setPhotoSelected(URL.createObjectURL(stamped));
        setPhotoTimestamp(serverTimestamp);
      } else {
        setClockOutFile(stamped);
        setClockOutSelected(URL.createObjectURL(stamped));
        setClockOutTimestamp(serverTimestamp);
      }
      setMessage(`Foto ${type === 'CHECK-IN' ? 'clock-in' : 'clock-out'} siap. Hari, tanggal, jam, WIB, dan ID karyawan sudah tertanam.`);
    } catch (err: any) {
      setError(`Gagal memberi timestamp pada foto: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleClockIn = async () => {
    if (!photoFile) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      // 1) Unggah foto selfie ke server.
      const form = new FormData();
      form.append('file', photoFile);
      const upRes = await fetch('/api/v1/uploads', { method: 'POST', body: form });
      const upData = await upRes.json();
      if (!upData.success) {
        setError(upData.message || 'Gagal mengunggah foto selfie.');
        return;
      }

      // 2) Catat absensi memakai URL foto hasil unggahan + koordinat GPS.
      const position = await getPosition();
      const res = await fetch('/api/v1/hris/clock-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          photoUrl: upData.url,
          deviceTimestamp: photoTimestamp || new Date().toISOString(),
          latitude: position?.latitude,
          longitude: position?.longitude,
        }),
      });
      const data = await res.json();
      if (!data.success) {
        setError(data.message);
        return;
      }
      setMessage(data.message);
      setPhotoFile(null);
      setPhotoSelected(null);
      setPhotoTimestamp(null);
      await load();
    } catch (err: any) {
      setError(`Gagal clock-in: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleClockOut = async () => {
    if (!clockOutFile) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const form = new FormData();
      form.append('file', clockOutFile);
      const upRes = await fetch('/api/v1/uploads', { method: 'POST', body: form });
      const upData = await upRes.json();
      if (!upData.success) throw new Error(upData.message || 'Gagal mengunggah foto check-out.');
      const position = await getPosition();
      const res = await fetch('/api/v1/hris/clock-out', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          photoUrl: upData.url,
          deviceTimestamp: clockOutTimestamp || new Date().toISOString(),
          latitude: position?.latitude,
          longitude: position?.longitude,
        }),
      });
      const data = await res.json();
      if (!data.success) {
        setError(data.message);
        return;
      }
      setMessage(data.message);
      setClockOutFile(null);
      setClockOutSelected(null);
      setClockOutTimestamp(null);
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

  return (
    <div className="km7-app-shell min-h-screen text-on-surface">
      {/* Sidebar desktop: menu karyawan dipisah per fungsi. */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-white/10 bg-[#102B1A] px-3 py-5 lg:flex">
        <Link href="/" className="flex items-center gap-3 rounded-2xl bg-brand-deep px-3 py-3 text-white" title="Kembali ke website">
          <Km7Logo
            className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white/10"
            imageClassName="h-full w-full object-contain p-1"
            fallbackClassName="text-[22px] text-brand-lime"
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
                  active ? 'bg-[#2F6F3D] text-white shadow-[0_8px_20px_rgba(0,0,0,0.18)]' : 'text-white/70 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className={`material-symbols-outlined text-[20px] ${active ? 'text-brand-lime' : ''}`}>{item.icon}</span>
                <span className="min-w-0 truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 pt-3">
          <div className="mb-2 flex items-center gap-2 px-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-mint text-brand-strong">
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
          <Link href="/" className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#E8F7F1] lg:hidden" aria-label="Beranda KM7">
            <Km7Logo
              className="flex h-full w-full items-center justify-center"
              imageClassName="h-full w-full object-contain p-1"
              fallbackClassName="text-[#0B8A66]"
            />
          </Link>
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-2">
              <h1 className="truncate text-sm font-extrabold tracking-tight text-[#10231B] sm:text-base">Portal Karyawan KM7</h1>
              <span className="hidden shrink-0 rounded-full bg-[#E8F7F1] px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#087354] sm:inline-flex">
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

      <main className="mx-auto max-w-6xl space-y-6 p-4 pb-28 sm:p-6 sm:pb-28 lg:p-8">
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
                  hint={todayShift?.notes || profile?.employee.shift || 'Hubungi admin bila jadwal belum tersedia.'}
                />
                <KpiCard
                  label="Status kehadiran"
                  icon={attendance?.clockOutAt ? 'check_circle' : attendance ? 'verified' : 'photo_camera'}
                  tone={attendance?.clockOutAt ? 'sky' : attendance ? 'forest' : 'amber'}
                  value={attendanceLabel}
                  hint={attendance ? `Masuk ${fmtTime(attendance.clockInAt)} WIB${attendance.clockOutAt ? ` · Pulang ${fmtTime(attendance.clockOutAt)} WIB` : ''}` : 'Selfie dengan watermark waktu server diperlukan.'}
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
            <div id="attendance-workspace" className="km7-premium-card scroll-mt-24 rounded-3xl p-5 sm:p-7 space-y-5">
              <div className="flex items-center justify-between border-b border-[#E3ECE6] pb-5">
                <div>
                    <p className="km7-eyebrow">Kehadiran hari ini</p><h2 className="mt-1 flex items-center gap-2 text-xl font-extrabold tracking-[-0.03em] text-[#10231B]">
                      <span className="material-symbols-outlined text-[#0B8A66]">photo_camera</span>
                    <span>Absensi Kehadiran Hari Ini</span>
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
                    Ambil selfie untuk check-in atau check-out. Waktu dari server dan lokasi akan diverifikasi bila geofence diaktifkan.
                  </p>
                </div>
                <div className="text-right">
                  <span className="block text-xs font-mono font-bold text-[#0B8A66]">{todayFull()}</span>
                  <span className="text-[10px] text-on-surface-variant">Zona Waktu: WIB (Server Synced)</span>
                </div>
              </div>

              {error && <p className="text-xs text-error">{error}</p>}
              {message && <p className="text-xs text-secondary">{message}</p>}

              {!attendance ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                  {/* Selfie Frame Preview */}
                  <div className="flex flex-col items-center justify-center border-2 border-dashed border-outline-variant/30 rounded-2xl p-6 h-64 bg-surface-container relative overflow-hidden">
                    {photoSelected ? (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={photoSelected}
                          alt="Selfie Preview"
                          className="w-full h-full object-cover rounded-xl"
                        />
                        <span className="absolute bottom-3 left-3 rounded-md bg-[#08150D]/85 px-2 py-1 text-[10px] font-bold text-white backdrop-blur-sm">
                          Timestamp WIB tertanam di foto
                        </span>
                      </>
                    ) : (
                      <div className="text-center space-y-2">
                        <span className="material-symbols-outlined text-4xl text-on-surface-variant">face</span>
                        <p className="text-xs text-on-surface-variant">Kamera Siap Mengambil Selfie</p>
                      </div>
                    )}

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      capture="user"
                       onChange={(event) => void handlePhotoChange(event, 'CHECK-IN')}
                      className="hidden"
                    />
                  </div>

                  {/* Action Buttons */}
                  <div className="space-y-4">
                    <button
                      onClick={handleTakeSelfie}
                      disabled={busy}
                      className="w-full py-3 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-bold flex items-center justify-center gap-2 border border-outline-variant/20 transition-all shadow-sm"
                    >
                      <span className="material-symbols-outlined text-[18px]">add_a_photo</span>
                      <span>{photoSelected ? 'Ambil Ulang Selfie' : 'Buka Kamera & Ambil Selfie'}</span>
                    </button>

                    {photoSelected && (
                      <div className="p-3 bg-surface-container rounded-xl text-xs space-y-1">
                        <div className="flex justify-between text-on-surface-variant">
                          <span>Integritas Waktu:</span>
                          <span className="text-secondary font-semibold">Divalidasi server (anti-backdate ✅)</span>
                        </div>
                        <div className="flex justify-between text-on-surface-variant">
                          <span>Foto:</span>
                          <span className="text-on-surface font-medium">
                            {photoFile ? `${(photoFile.size / 1024).toFixed(0)} KB · siap diunggah` : '—'}
                          </span>
                        </div>
                      </div>
                    )}

                    <button
                      onClick={handleClockIn}
                      disabled={!photoFile || busy}
                      className={`w-full py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-md ${
                        photoFile && !busy
                          ? 'bg-secondary text-on-secondary hover:bg-secondary/90 cursor-pointer'
                          : 'bg-surface-container text-on-surface-variant/40 cursor-not-allowed'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[18px]">check_circle</span>
                      <span>{busy ? 'Mengirim…' : 'KIRIM PRESENSI CLOCK-IN'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                /* Sudah Clock-In */
                <div className="p-5 rounded-2xl bg-secondary-container/20 border border-secondary/30 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-secondary">verified</span>
                      <div>
                        <h3 className="font-bold text-sm text-secondary">Presensi Masuk Tercatat</h3>
                        <p className="text-xs text-on-surface-variant">
                          Waktu: {fmtTime(attendance.clockInAt)} WIB
                        </p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-secondary text-on-secondary text-xs font-bold uppercase">
                      {attendance.status === 'LATE' ? 'Terlambat' : 'Tepat Waktu'}
                    </span>
                  </div>

                   {!attendance.clockOutAt ? (
                     <div className="grid gap-4 border-t border-secondary/20 pt-4 md:grid-cols-[180px_1fr]">
                       <div className="relative flex h-36 items-center justify-center overflow-hidden rounded-xl border border-dashed border-outline-variant/40 bg-surface-container">
                         {clockOutSelected ? (
                           // eslint-disable-next-line @next/next/no-img-element
                           <img src={clockOutSelected} alt="Pratinjau foto check-out" className="h-full w-full object-cover" />
                         ) : (
                           <div className="text-center text-on-surface-variant"><span className="material-symbols-outlined text-3xl">photo_camera</span><p className="mt-1 text-[10px]">Foto check-out wajib</p></div>
                         )}
                         {clockOutSelected && <span className="absolute bottom-2 left-2 rounded bg-[#08150D]/85 px-1.5 py-1 text-[9px] font-bold text-white">Timestamp WIB tertanam</span>}
                         <input ref={clockOutInputRef} type="file" accept="image/jpeg,image/png,image/webp" capture="user" onChange={(event) => void handlePhotoChange(event, 'CHECK-OUT')} className="hidden" />
                       </div>
                       <div className="flex flex-col justify-center gap-2">
                         <p className="text-xs leading-relaxed text-on-surface-variant">Ambil selfie check-out. Hari, tanggal, jam WIB, dan ID karyawan akan tertanam permanen di gambar.</p>
                         <div className="flex flex-wrap gap-2">
                           <button type="button" onClick={() => clockOutInputRef.current?.click()} disabled={busy} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-outline-variant bg-white px-4 text-xs font-bold text-on-surface disabled:opacity-50"><span className="material-symbols-outlined text-[18px]">add_a_photo</span>{clockOutSelected ? 'Ambil Ulang' : 'Ambil Foto Check-Out'}</button>
                           <button onClick={handleClockOut} disabled={!clockOutFile || busy} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-tertiary-container px-4 text-xs font-bold text-on-tertiary-container transition hover:bg-tertiary hover:text-on-tertiary disabled:cursor-not-allowed disabled:opacity-50"><span className="material-symbols-outlined text-[18px]">logout</span>{busy ? 'Memproses…' : 'Kirim Clock-Out'}</button>
                         </div>
                       </div>
                     </div>
                  ) : (
                    <div className="p-3 bg-surface-container rounded-xl text-xs text-on-surface-variant">
                      Clock-Out tercatat pada:{' '}
                      <strong className="text-on-surface">{fmtTime(attendance.clockOutAt)} WIB</strong>. Terima
                      kasih atas dedikasi Anda hari ini!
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
              <div className="flex items-center justify-between border-b border-[#E3ECE6] pb-4">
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
                          <td className="p-2"><Badge tone={row.status === 'LATE' ? 'warning' : 'success'}>{row.status === 'LATE' ? 'Terlambat' : row.status === 'ABSENT' ? 'Tidak hadir' : 'Tepat waktu'}</Badge></td>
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

      {/* Mobile/tablet: menu bawah agar semua fungsi terpisah dan mudah dijangkau. */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-line bg-white/95 px-1 pb-[env(safe-area-inset-bottom)] pt-1 shadow-[0_-8px_24px_rgba(15,38,28,0.08)] backdrop-blur-xl lg:hidden"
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
              className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[9px] font-bold transition ${
                active ? 'text-brand-emerald' : 'text-muted'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]">{item.icon}</span>
              <span className="max-w-full truncate px-0.5">{item.short}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
