'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { signOut } from 'next-auth/react';

interface ShiftView {
  date: string;
  startTime: string;
  endTime: string;
  notes?: string;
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
}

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

export default function EmployeePortalPage() {
  const [profile, setProfile] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notEmployee, setNotEmployee] = useState(false);

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoSelected, setPhotoSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/v1/hris/me');
      const data = await res.json();
      if (res.status === 404) {
        setNotEmployee(true);
        return;
      }
      if (!data.success) {
        setError(data.message || 'Gagal memuat data karyawan.');
        return;
      }
      setProfile({ employee: data.employee, attendance: data.attendance, shifts: data.shifts ?? [], today: data.today });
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
  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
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

    setPhotoFile(file);
    setPhotoSelected(URL.createObjectURL(file));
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

      // 2) Catat absensi memakai URL foto hasil unggahan.
      const res = await fetch('/api/v1/hris/clock-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ photoUrl: upData.url, deviceTimestamp: new Date().toISOString() }),
      });
      const data = await res.json();
      if (!data.success) {
        setError(data.message);
        return;
      }
      setMessage(data.message);
      setPhotoFile(null);
      setPhotoSelected(null);
      await load();
    } catch (err: any) {
      setError(`Gagal clock-in: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleClockOut = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/v1/hris/clock-out', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!data.success) {
        setError(data.message);
        return;
      }
      setMessage(data.message);
      await load();
    } catch (err: any) {
      setError(`Gagal clock-out: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const attendance = profile?.attendance ?? null;

  return (
    <div className="min-h-screen bg-background text-on-surface">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 bg-surface-container-lowest/90 backdrop-blur-md border-b border-outline-variant/20 px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/" className="p-2 bg-surface-container rounded-lg text-secondary">
            <span className="material-symbols-outlined">sports_soccer</span>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-bold text-base text-on-surface">Portal Karyawan KM7</h1>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-secondary-container text-on-secondary-container uppercase">
                ROLE: KARYAWAN
              </span>
            </div>
            <p className="text-xs text-on-surface-variant">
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
          className="text-xs text-on-surface-variant hover:text-error flex items-center gap-1 font-semibold transition-colors"
        >
          <span className="material-symbols-outlined text-sm">logout</span>
          <span>Keluar</span>
        </button>
      </header>

      <main className="max-w-4xl mx-auto p-4 sm:p-6 space-y-6">
        {notEmployee ? (
          <div className="bg-surface-container-low border border-outline-variant/20 rounded-2xl p-6 text-sm text-on-surface-variant">
            Akun ini belum terhubung ke data karyawan. Hubungi admin untuk menautkan akun Anda.
          </div>
        ) : (
          <>
            {/* SECTION 1: PRESENSI / ATTENDANCE */}
            <div className="bg-surface-container-low border border-outline-variant/20 rounded-2xl p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-outline-variant/15 pb-4">
                <div>
                  <h2 className="font-bold text-lg text-on-surface flex items-center gap-2">
                    <span className="material-symbols-outlined text-secondary">photo_camera</span>
                    <span>Absensi Kehadiran Hari Ini</span>
                  </h2>
                  <p className="text-xs text-on-surface-variant">
                    Wajib unggah foto selfie bukti kehadiran. Dilengkapi verifikasi server anti-backdating.
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xs font-mono text-secondary font-bold block">{todayFull()}</span>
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
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={photoSelected}
                        alt="Selfie Preview"
                        className="w-full h-full object-cover rounded-xl"
                      />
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
                      onChange={handlePhotoChange}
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
                    <div className="pt-2">
                      <button
                        onClick={handleClockOut}
                        disabled={busy}
                        className="px-5 py-2.5 rounded-xl bg-tertiary-container hover:bg-tertiary text-on-tertiary-container hover:text-on-tertiary text-xs font-bold flex items-center gap-2 transition-all disabled:opacity-50"
                      >
                        <span className="material-symbols-outlined text-[18px]">logout</span>
                        <span>{busy ? 'Memproses…' : 'Clock-Out (Selesai Bekerja)'}</span>
                      </button>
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

            {/* SECTION 2: JADWAL SHIFT (READ-ONLY) */}
            <div className="bg-surface-container-low border border-outline-variant/20 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-outline-variant/15 pb-3">
                <div>
                  <h2 className="font-bold text-base text-on-surface flex items-center gap-2">
                    <span className="material-symbols-outlined text-primary">calendar_month</span>
                    <span>Jadwal Shift 7 Hari (Read-Only)</span>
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
          </>
        )}
      </main>
    </div>
  );
}
