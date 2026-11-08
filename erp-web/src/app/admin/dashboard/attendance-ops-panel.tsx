'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';

interface Geofence {
  enabled: boolean;
  latitude: number | null;
  longitude: number | null;
  radiusMeters: number;
}

interface AttendanceOption {
  id: string;
  employeeId: string;
  employeeName?: string;
  clockInAt: string;
  clockOutAt?: string;
  status: string;
}

interface CorrectionRow {
  id: string;
  attendanceId: string;
  attendanceDate: string | null;
  employeeName: string;
  position: string;
  currentClockInAt: string | null;
  currentClockOutAt: string | null;
  currentStatus: string | null;
  requestedClockInAt: string | null;
  requestedClockOutAt: string | null;
  requestedStatus: string | null;
  reason: string;
  status: string;
  requestedByName: string | null;
  requestedAt: string;
  reviewedByName: string | null;
}

const fmtWib = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '-';

const toLocalInput = (iso: string | null) => {
  if (!iso) return '';
  const date = new Date(iso);
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 16);
};

const emptyCorrection = { attendanceId: '', clockInAt: '', clockOutAt: '', status: '', reason: '' };

export default function AttendanceOpsPanel({ selectedDate }: { selectedDate: string }) {
  const [geofence, setGeofence] = useState<Geofence | null>(null);
  const [fenceForm, setFenceForm] = useState({ latitude: '', longitude: '', radiusMeters: '100' });
  const [attendance, setAttendance] = useState<AttendanceOption[]>([]);
  const [corrections, setCorrections] = useState<CorrectionRow[]>([]);
  const [form, setForm] = useState(emptyCorrection);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const shiftImport = useRef<HTMLInputElement | null>(null);
  const attendanceImport = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const [fenceRes, attRes, corrRes] = await Promise.all([
        fetch('/api/v1/hris/geofence', { cache: 'no-store' }),
        fetch(`/api/v1/hris/attendance?date=${selectedDate}`, { cache: 'no-store' }),
        fetch('/api/v1/hris/attendance/corrections', { cache: 'no-store' }),
      ]);
      const [fenceData, attData, corrData] = await Promise.all([
        fenceRes.json(),
        attRes.json(),
        corrRes.json(),
      ]);
      if (fenceData.success) {
        setGeofence(fenceData.geofence);
        setFenceForm({
          latitude: fenceData.geofence.latitude !== null ? String(fenceData.geofence.latitude) : '',
          longitude: fenceData.geofence.longitude !== null ? String(fenceData.geofence.longitude) : '',
          radiusMeters: String(fenceData.geofence.radiusMeters || 100),
        });
      }
      if (attData.success) setAttendance((attData.attendance as AttendanceOption[]) ?? []);
      if (corrData.success) setCorrections(corrData.rows as CorrectionRow[]);
    } catch (err: any) {
      setError(`Gagal memuat panel absensi: ${err.message}`);
    }
  }, [selectedDate]);

  useEffect(() => {
    void load();
  }, [load]);

  const saveFence = async (event: React.FormEvent) => {
    event.preventDefault();
    setNotice('');
    setError('');
    try {
      const res = await fetch('/api/v1/hris/geofence', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          latitude: fenceForm.latitude.trim() === '' ? null : Number(fenceForm.latitude),
          longitude: fenceForm.longitude.trim() === '' ? null : Number(fenceForm.longitude),
          radiusMeters: Number(fenceForm.radiusMeters || 0),
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message);
      setNotice(data.message);
      setGeofence(data.geofence);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setError('Browser tidak mendukung geolokasi.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setFenceForm((prev) => ({
          ...prev,
          latitude: position.coords.latitude.toFixed(7),
          longitude: position.coords.longitude.toFixed(7),
        }));
        setNotice('Koordinat diambil dari lokasi perangkat ini. Simpan untuk mengaktifkan geofence.');
      },
      (geoError) => setError(`Gagal mengambil lokasi: ${geoError.message}`),
      { enableHighAccuracy: true, timeout: 10_000 }
    );
  };

  const submitCorrection = async (event: React.FormEvent) => {
    event.preventDefault();
    setNotice('');
    setError('');
    try {
      const res = await fetch('/api/v1/hris/attendance/corrections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          attendanceId: form.attendanceId,
          clockInAt: form.clockInAt ? new Date(form.clockInAt).toISOString() : undefined,
          clockOutAt: form.clockOutAt ? new Date(form.clockOutAt).toISOString() : undefined,
          status: form.status || undefined,
          reason: form.reason,
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message);
      setNotice(data.message);
      setForm(emptyCorrection);
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const review = async (row: CorrectionRow, action: 'APPROVE' | 'REJECT') => {
    const note = window.prompt(action === 'APPROVE' ? 'Catatan persetujuan (opsional):' : 'Alasan penolakan:', '');
    if (note === null) return;
    const res = await fetch('/api/v1/hris/attendance/corrections', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: row.id, action, note }),
    });
    const data = await res.json();
    setNotice(data.message ?? '');
    if (!data.success) setError(data.message);
    await load();
  };

  const importCsv = async (file: File, endpoint: string, label: string) => {
    setNotice('');
    setError('');
    try {
      const body = new FormData();
      body.append('file', file);
      const res = await fetch(endpoint, { method: 'POST', body });
      const data = await res.json();
      if (!data.success) throw new Error(data.message);
      setNotice(`${label}: ${data.message}`);
      if (Array.isArray(data.errors) && data.errors.length) {
        setError(data.errors.slice(0, 5).map((item: any) => `Baris ${item.line}: ${item.message}`).join(' · '));
      }
      await load();
    } catch (err: any) {
      setError(`${label} gagal: ${err.message}`);
    }
  };

  const pending = corrections.filter((row) => row.status === 'PENDING');
  const history = corrections.filter((row) => row.status !== 'PENDING').slice(0, 10);

  return (
    <div className="space-y-5">
      {(notice || error) && (
        <div className={`rounded-xl border p-3 text-xs ${error ? 'border-error/30 bg-error-container/40 text-error' : 'border-secondary/30 bg-secondary-container/30 text-on-secondary-container'}`}>
          {error || notice}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-outline-variant/20 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-on-surface">Lokasi Absensi (Geofence)</h3>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${geofence?.enabled ? 'bg-secondary-container text-on-secondary-container' : 'bg-surface-container text-on-surface-variant'}`}>
              {geofence?.enabled ? 'AKTIF' : 'NONAKTIF'}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-on-surface-variant">
            Isi koordinat arena dan radius. Saat aktif, absensi wajib membawa GPS dalam radius tersebut.
          </p>
          <form onSubmit={saveFence} className="mt-3 grid gap-2 sm:grid-cols-2">
            <label className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
              Latitude
              <input value={fenceForm.latitude} onChange={(e) => setFenceForm((p) => ({ ...p, latitude: e.target.value }))} inputMode="decimal" placeholder="-6.xxxxxx" className="mt-1 block w-full rounded-lg border border-outline-variant/40 bg-white px-3 py-2 text-xs font-normal text-on-surface" />
            </label>
            <label className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
              Longitude
              <input value={fenceForm.longitude} onChange={(e) => setFenceForm((p) => ({ ...p, longitude: e.target.value }))} inputMode="decimal" placeholder="106.xxxxxx" className="mt-1 block w-full rounded-lg border border-outline-variant/40 bg-white px-3 py-2 text-xs font-normal text-on-surface" />
            </label>
            <label className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
              Radius (meter)
              <input value={fenceForm.radiusMeters} onChange={(e) => setFenceForm((p) => ({ ...p, radiusMeters: e.target.value.replace(/[^\d]/g, '') }))} inputMode="numeric" className="mt-1 block w-full rounded-lg border border-outline-variant/40 bg-white px-3 py-2 text-xs font-normal text-on-surface" />
            </label>
            <div className="flex items-end gap-2">
              <button type="button" onClick={useMyLocation} className="rounded-lg border border-outline-variant/40 px-3 py-2 text-[11px] font-bold text-on-surface">Gunakan lokasi saya</button>
              <button type="submit" className="rounded-lg bg-secondary px-3 py-2 text-[11px] font-bold text-on-secondary">Simpan</button>
            </div>
          </form>
          <button
            type="button"
            onClick={() => {
              setFenceForm({ latitude: '', longitude: '', radiusMeters: '0' });
              setNotice('Kosongkan koordinat lalu klik Simpan untuk menonaktifkan geofence.');
            }}
            className="mt-2 text-[11px] font-semibold text-on-surface-variant underline"
          >
            Nonaktifkan geofence
          </button>
        </div>

        <div className="rounded-xl border border-outline-variant/20 bg-white p-4">
          <h3 className="text-sm font-bold text-on-surface">Import CSV Absensi &amp; Shift</h3>
          <p className="mt-1 text-[11px] text-on-surface-variant">
            Shift: <code>employee_id/nama, tanggal, mulai, selesai, catatan</code>. Absensi: <code>employee_id/nama, tanggal, masuk, keluar, status, foto</code>.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <input ref={shiftImport} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void importCsv(file, '/api/v1/hris/shifts/import', 'Import shift'); }} />
            <input ref={attendanceImport} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void importCsv(file, '/api/v1/hris/attendance/import', 'Import absensi'); }} />
            <button onClick={() => shiftImport.current?.click()} className="rounded-lg border border-outline-variant/40 px-3 py-2 text-[11px] font-bold">Import Shift</button>
            <button onClick={() => attendanceImport.current?.click()} className="rounded-lg border border-outline-variant/40 px-3 py-2 text-[11px] font-bold">Import Absensi</button>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-outline-variant/20 bg-white p-4">
        <h3 className="text-sm font-bold text-on-surface">Ajukan Koreksi Absensi</h3>
        <p className="mt-1 text-[11px] text-on-surface-variant">
          Koreksi memerlukan persetujuan admin lain bila tersedia. Semua perubahan tercatat di audit log.
        </p>
        <form onSubmit={submitCorrection} className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <select required value={form.attendanceId} onChange={(e) => setForm((p) => ({ ...p, attendanceId: e.target.value }))} className="rounded-lg border border-outline-variant/40 bg-white px-3 py-2 text-xs lg:col-span-2">
            <option value="">Pilih absensi {selectedDate}…</option>
            {attendance.map((row) => (
              <option key={row.id} value={row.id}>
                {row.employeeName ?? row.employeeId} · masuk {fmtWib(row.clockInAt)}
              </option>
            ))}
          </select>
          <select value={form.status} onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))} className="rounded-lg border border-outline-variant/40 bg-white px-3 py-2 text-xs">
            <option value="">Status (opsional)</option>
            <option value="PRESENT">PRESENT</option>
            <option value="LATE">LATE</option>
            <option value="ABSENT">ABSENT</option>
          </select>
          <input type="datetime-local" value={form.clockInAt} onChange={(e) => setForm((p) => ({ ...p, clockInAt: e.target.value }))} className="rounded-lg border border-outline-variant/40 bg-white px-3 py-2 text-xs" aria-label="Jam masuk baru" />
          <input type="datetime-local" value={form.clockOutAt} onChange={(e) => setForm((p) => ({ ...p, clockOutAt: e.target.value }))} className="rounded-lg border border-outline-variant/40 bg-white px-3 py-2 text-xs" aria-label="Jam keluar baru" />
          <input required value={form.reason} onChange={(e) => setForm((p) => ({ ...p, reason: e.target.value }))} placeholder="Alasan koreksi" className="rounded-lg border border-outline-variant/40 bg-white px-3 py-2 text-xs lg:col-span-3" />
          <button type="submit" className="rounded-lg bg-secondary px-3 py-2 text-xs font-bold text-on-secondary">Ajukan Koreksi</button>
        </form>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-outline-variant/20 bg-white p-4">
          <h3 className="text-sm font-bold text-on-surface">Menunggu Persetujuan ({pending.length})</h3>
          <div className="mt-3 space-y-2">
            {pending.map((row) => (
              <div key={row.id} className="rounded-lg border border-outline-variant/20 p-3 text-[11px]">
                <p className="font-semibold text-on-surface">{row.employeeName} · {row.attendanceDate}</p>
                <p className="text-on-surface-variant">
                  Masuk {fmtWib(row.currentClockInAt)} → {fmtWib(row.requestedClockInAt)} · Keluar {fmtWib(row.currentClockOutAt)} → {fmtWib(row.requestedClockOutAt)} · Status {row.currentStatus} → {row.requestedStatus ?? '-'}
                </p>
                <p className="text-on-surface-variant">Alasan: {row.reason} · Diajukan {row.requestedByName ?? '-'}</p>
                <div className="mt-2 flex gap-2">
                  <button onClick={() => void review(row, 'APPROVE')} className="rounded-lg bg-secondary px-3 py-1.5 text-[11px] font-bold text-on-secondary">Setujui</button>
                  <button onClick={() => void review(row, 'REJECT')} className="rounded-lg border border-error/40 px-3 py-1.5 text-[11px] font-bold text-error">Tolak</button>
                </div>
              </div>
            ))}
            {pending.length === 0 && <p className="text-xs text-on-surface-variant">Tidak ada koreksi menunggu.</p>}
          </div>
        </div>
        <div className="rounded-xl border border-outline-variant/20 bg-white p-4">
          <h3 className="text-sm font-bold text-on-surface">Riwayat Koreksi Terakhir</h3>
          <div className="mt-3 space-y-2">
            {history.map((row) => (
              <div key={row.id} className="rounded-lg border border-outline-variant/20 p-2 text-[11px]">
                <p className="font-semibold text-on-surface">{row.employeeName} · {row.attendanceDate} · {row.status}</p>
                <p className="text-on-surface-variant">Oleh {row.reviewedByName ?? '-'} · {row.reason}</p>
              </div>
            ))}
            {history.length === 0 && <p className="text-xs text-on-surface-variant">Belum ada riwayat koreksi.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
