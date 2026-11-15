'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActionMenu } from '@/components/ui/action-menu';
import { KpiCard } from '@/components/ui';
import { renderShiftPng, savedShiftCode } from '@/lib/shift-image';
import AttendanceOpsPanel from './attendance-ops-panel';
import type { HolidayRow } from './dashboard-types';
import {
  dateInMonth,
  patternForRole,
  shiftColorClass,
  type MonthlyEmployeeSchedule,
  type MonthlyShiftRow,
} from '@/lib/hris-schedule';

interface EmployeeRow {
  id: string;
  nama: string;
  posisi: string;
  phone: string | null;
  email: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  dailyRate: number;
  shift: string;
  historyCount: number;
  canDeletePermanently: boolean;
}

interface AttendanceRow {
  id: string;
  employeeId: string;
  employeeName?: string;
  clockInAt: string;
  clockOutAt?: string;
  photoUrl: string;
  clockOutPhotoUrl?: string;
  status: string;
  scheduleDispute?: boolean;
}

interface ShiftEvidenceRow {
  id: string;
  employeeName?: string;
  attendanceDate: string;
  reason: string;
  screenshotUrl: string;
  ocrStatus: string;
  reviewStatus: string;
  detectedName?: string | null;
  detectedDivision?: string | null;
  messageTime?: string | null;
  newStartTime?: string | null;
  newEndTime?: string | null;
  isOff: boolean;
}

interface HrisPanelProps {
  selectedDate: string;
  holidays?: HolidayRow[];
}

const EMPTY_FORM = { nama: '', phone: '', email: '', password: '', posisi: '', dailyRate: '' };

const fmtWibTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
  });

const ATTENDANCE_STATUS: Record<string, string> = {
  PRESENT: 'Hadir',
  LATE: 'Terlambat',
  ABSENT: 'Tidak hadir',
  LEAVE: 'Cuti',
  HOLIDAY: 'Libur',
};

const shortMonth = (month: string) => {
  const [year, value] = month.split('-').map(Number);
  return new Date(Date.UTC(year, value - 1, 1)).toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
};

/** Parser CSV sederhana dengan dukungan tanda kutip ganda. */
const parseCsv = (text: string): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch !== '\r') {
      field += ch;
    }
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((cell) => cell.trim() !== ''));
};

const csvCell = (value: string) =>
  /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

export default function HrisPanel({ selectedDate, holidays = [] }: HrisPanelProps) {
  const [tab, setTab] = useState<'employees' | 'schedule' | 'attendance'>('employees');
  const [search, setSearch] = useState('');
  const [division, setDivision] = useState('');
  const [attendanceStatus, setAttendanceStatus] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageBusy, setImageBusy] = useState(false);
  const [scheduleDivision, setScheduleDivision] = useState('');
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  useEffect(() => () => { if (imageUrl) URL.revokeObjectURL(imageUrl); }, [imageUrl]);
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRow[]>([]);
  const [shiftEvidence, setShiftEvidence] = useState<ShiftEvidenceRow[]>([]);
  const [month, setMonth] = useState(selectedDate.slice(0, 7));
  const [schedule, setSchedule] = useState<MonthlyEmployeeSchedule[]>([]);
  const [scheduleDays, setScheduleDays] = useState(30);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [manualOpen, setManualOpen] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const shiftImportInputRef = useRef<HTMLInputElement | null>(null);
  const attendanceImportInputRef = useRef<HTMLInputElement | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [shiftForm, setShiftForm] = useState({
    employeeId: '',
    date: selectedDate,
    startTime: '08:00',
    endTime: '16:00',
    notes: '',
  });

  useEffect(() => {
    setMonth(selectedDate.slice(0, 7));
    setShiftForm((prev) => ({ ...prev, date: selectedDate }));
  }, [selectedDate]);

  const loadEmployees = useCallback(async (date: string) => {
    const [employeeRes, attendanceRes, evidenceRes] = await Promise.all([
      fetch(`/api/v1/hris/employees?date=${date}`, { cache: 'no-store' }),
      fetch(`/api/v1/hris/attendance?date=${date}`, { cache: 'no-store' }),
      fetch(`/api/v1/hris/shift-change?date=${date}`, { cache: 'no-store' }),
    ]);
    const employeeData = await employeeRes.json();
    const attendanceData = await attendanceRes.json();
    if (employeeData?.success) setEmployees(employeeData.employees as EmployeeRow[]);
    if (attendanceData?.success) setAttendance(attendanceData.attendance as AttendanceRow[]);
    const evidenceData = await evidenceRes.json();
    if (evidenceData?.success) setShiftEvidence(evidenceData.rows as ShiftEvidenceRow[]);
  }, []);

  const reviewShiftEvidence = async (id: string, reviewStatus: 'VERIFIED' | 'REJECTED') => {
    const response = await fetch(`/api/v1/hris/shift-change/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reviewStatus }),
    });
    const data = await response.json();
    if (!data.success) throw new Error(data.message || 'Gagal meninjau bukti.');
    setShiftEvidence((rows) => rows.map((row) => row.id === id ? { ...row, reviewStatus } : row));
    setMessage(data.message || 'Bukti diperbarui.');
  };

  const loadMonth = useCallback(async (value: string) => {
    setImageUrl('');
    if (!value) return;
    const res = await fetch(`/api/v1/hris/shifts/month?month=${value}`, { cache: 'no-store' });
    const data = await res.json();
    if (data?.success) {
      setSchedule(data.employees as MonthlyEmployeeSchedule[]);
      setScheduleDays(data.days as number);
    }
  }, []);

  useEffect(() => {
    void loadEmployees(selectedDate);
  }, [selectedDate, loadEmployees]);

  useEffect(() => {
    void loadMonth(month);
  }, [month, loadMonth]);

  const groupedSchedule = useMemo(
    () => ({
      Security: schedule.filter((row) => row.label === 'Security'),
      Lapangan: schedule.filter((row) => row.label === 'Petugas Lapangan'),
    }),
    [schedule]
  );
  const hasAnyShift = schedule.some(
    (employee) =>
      employee.shifts.length > 0 &&
      (!scheduleDivision || employee.label === scheduleDivision)
  );
  const holidayByDate = useMemo(
    () => new Map(holidays.map((holiday) => [holiday.date, holiday.name])),
    [holidays]
  );

  const handleSubmitEmployee = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.nama.trim() || !form.posisi.trim()) {
      setMessage('Nama dan posisi wajib diisi. Nomor WhatsApp boleh diisi nanti.');
      return;
    }
    if (form.password && form.password.length < 8) {
      setMessage('Password minimal 8 karakter.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const res = await fetch(
        editingId ? `/api/v1/hris/employees/${editingId}` : '/api/v1/hris/employees',
        {
          method: editingId ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(form),
        }
      );
      const data = await res.json();
      setMessage(data.message ?? (data.success ? 'Data karyawan disimpan.' : 'Gagal menyimpan.'));
      if (data.success) {
        setForm(EMPTY_FORM);
        setEditingId(null);
        await Promise.all([loadEmployees(selectedDate), loadMonth(month)]);
      }
    } catch (err: any) {
      setMessage(`Gagal menyimpan: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleEdit = (employee: EmployeeRow) => {
    setEditingId(employee.id);
    setForm({
      nama: employee.nama,
      phone: employee.phone ?? '',
      email: employee.email ?? '',
      password: '',
      posisi: employee.posisi,
      dailyRate: String(employee.dailyRate ?? 0),
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleStatus = async (employee: EmployeeRow) => {
    setBusy(true);
    setMessage('');
    try {
      const nextStatus = employee.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
      const res = await fetch(`/api/v1/hris/employees/${employee.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      setMessage(data.message ?? 'Status karyawan diperbarui.');
      await Promise.all([loadEmployees(selectedDate), loadMonth(month)]);
    } catch (err: any) {
      setMessage(`Gagal mengubah status: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleArchiveEmployee = async (employee: EmployeeRow) => {
    if (!window.confirm(`Nonaktifkan ${employee.nama}? Akun dan nomor WhatsApp tidak dapat dipakai sampai diaktifkan kembali, tetapi riwayat tetap tersimpan.`)) return;
    setBusy(true);
    setMessage('');
    try {
      const res = await fetch(`/api/v1/hris/employees/${employee.id}`, { method: 'DELETE' });
      const data = await res.json();
      setMessage(data.message ?? (data.success ? 'Karyawan dinonaktifkan.' : 'Gagal menonaktifkan karyawan.'));
      if (data.success) await Promise.all([loadEmployees(selectedDate), loadMonth(month)]);
    } catch (err: any) {
      setMessage(`Gagal menonaktifkan karyawan: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handlePermanentDeleteEmployee = async (employee: EmployeeRow) => {
    if (!employee.canDeletePermanently) {
      window.alert(
        `${employee.nama} memiliki ${employee.historyCount} riwayat shift/absensi/payroll, sehingga tidak dapat dihapus permanen.\n\nGunakan tombol Nonaktifkan agar akun tidak bisa dipakai lagi tetapi riwayat tetap aman.`
      );
      return;
    }
    if (
      !window.confirm(
        `Hapus permanen ${employee.nama}?\nData karyawan dan akun login akan hilang. Tindakan ini tidak bisa dibatalkan.`
      )
    ) {
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const res = await fetch(`/api/v1/hris/employees/${employee.id}?permanent=true`, {
        method: 'DELETE',
      });
      const data = await res.json();
      setMessage(
        data.message ?? (data.success ? 'Karyawan dihapus permanen.' : 'Gagal menghapus karyawan.')
      );
      if (data.success) await Promise.all([loadEmployees(selectedDate), loadMonth(month)]);
      else window.alert(data.message || 'Gagal menghapus karyawan.');
    } catch (err: any) {
      setMessage(`Gagal menghapus karyawan: ${err.message}`);
      window.alert(`Gagal menghapus karyawan: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteShiftFor = async (employee: Pick<EmployeeRow, 'id' | 'nama'>, date: string) => {
    if (!window.confirm(`Hapus shift ${employee.nama} pada ${date}?`)) return;
    setBusy(true);
    setMessage('');
    try {
      const res = await fetch(
        `/api/v1/hris/shifts?employeeId=${encodeURIComponent(employee.id)}&date=${encodeURIComponent(date)}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      setMessage(data.message ?? (data.success ? 'Shift dihapus.' : 'Gagal menghapus shift.'));
      if (data.success) await Promise.all([loadEmployees(selectedDate), loadMonth(month)]);
    } catch (err: any) {
      setMessage(`Gagal menghapus shift: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleGenerate = async () => {
    if (employees.length === 0) {
      setMessage('Tambahkan karyawan terlebih dahulu.');
      return;
    }
    if (
      !window.confirm(
        `Buat ulang jadwal ${shortMonth(month)}?\nShift manual pada bulan ini akan ditimpa (shift yang sudah punya absensi tetap dipertahankan).`
      )
    ) {
      return;
    }
    setImageUrl('');
    setBusy(true);
    setMessage('');
    try {
      const res = await fetch('/api/v1/hris/shifts/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month }),
      });
      const data = await res.json();
      setMessage(data.message ?? (data.success ? 'Jadwal dibuat.' : 'Gagal membuat jadwal.'));
      if (data.success) {
        await Promise.all([loadEmployees(selectedDate), loadMonth(month)]);
        setTab('schedule');
        await previewImage();
      }
    } catch (err: any) {
      setMessage(`Gagal membuat jadwal: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveShift = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!shiftForm.employeeId) {
      setMessage('Pilih karyawan untuk diatur shift-nya.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const res = await fetch('/api/v1/hris/shifts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(shiftForm),
      });
      const data = await res.json();
      setMessage(data.message ?? (data.success ? 'Shift disimpan.' : 'Gagal menyimpan shift.'));
      if (data.success) {
        await Promise.all([loadEmployees(selectedDate), loadMonth(month)]);
      }
    } catch (err: any) {
      setMessage(`Gagal menyimpan shift: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteShift = async () => {
    if (!shiftForm.employeeId || !window.confirm('Hapus shift pada tanggal ini?')) return;
    setBusy(true);
    setMessage('');
    try {
      const res = await fetch(
        `/api/v1/hris/shifts?employeeId=${encodeURIComponent(shiftForm.employeeId)}&date=${shiftForm.date}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      setMessage(data.message ?? (data.success ? 'Shift dihapus.' : 'Gagal menghapus shift.'));
      if (data.success) {
        await Promise.all([loadEmployees(selectedDate), loadMonth(month)]);
      }
    } catch (err: any) {
      setMessage(`Gagal menghapus shift: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const startEditShift = (employee: Pick<EmployeeRow, 'id' | 'nama'>, shift?: MonthlyShiftRow) => {
    setTab('schedule');
    setShiftForm({
      employeeId: employee.id,
      date: shift?.date ?? selectedDate,
      startTime: shift?.startTime ?? '08:00',
      endTime: shift?.endTime ?? '16:00',
      notes: shift?.notes ?? '',
    });
    setManualOpen(true);
    document
      .getElementById('manual-shift-form')
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const exportEmployeesCsv = () => {
    const header = ['nama', 'posisi', 'email', 'phone', 'status'];
    const lines = [
      header.join(','),
      ...employees.map((employee) =>
        [employee.nama, employee.posisi, employee.email ?? '', employee.phone ?? '', employee.status]
          .map(csvCell)
          .join(',')
      ),
    ];
    const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `karyawan-km7-${selectedDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const importEmployeesCsv = async (file: File) => {
    setImportBusy(true);
    setMessage('');
    try {
      const rows = parseCsv(await file.text());
      if (!rows.length) throw new Error('File CSV kosong.');
      const header = rows[0].map((cell) => cell.trim().toLowerCase());
      const hasHeader = header.includes('nama');
      const start = hasHeader ? 1 : 0;
      const index = (name: string) => header.indexOf(name);
      let success = 0;
      const failures: string[] = [];

      for (let i = start; i < rows.length; i++) {
        const cells = rows[i];
        const pick = (name: string, fallbackIndex: number) => {
          const idx = hasHeader ? index(name) : fallbackIndex;
          return idx >= 0 ? String(cells[idx] ?? '').trim() : '';
        };
        const nama = pick('nama', 0);
        const posisi = pick('posisi', 1);
        const email = pick('email', 2);
        const phone = pick('phone', 3);
        const password = pick('password', 4);
        if (!nama || !posisi) {
          failures.push(`Baris ${i + 1}: nama/posisi kosong`);
          continue;
        }
        const res = await fetch('/api/v1/hris/employees', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nama,
            posisi,
            email: email || undefined,
            phone: phone || undefined,
            password: password || undefined,
          }),
        });
        const data = await res.json();
        if (data.success) success += 1;
        else failures.push(`${nama}: ${data.message ?? 'gagal'}`);
      }

      setMessage(
        `Import selesai: ${success} karyawan ditambahkan${
          failures.length ? `, ${failures.length} gagal (${failures.slice(0, 3).join('; ')})` : ''
        }.`
      );
      await loadEmployees(selectedDate);
      await loadMonth(month);
    } catch (err: any) {
      setMessage(`Import gagal: ${err.message}`);
    } finally {
      setImportBusy(false);
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  const importOperationalCsv = async (file: File, endpoint: string, label: string) => {
    setImportBusy(true);
    setMessage('');
    try {
      const body = new FormData();
      body.append('file', file);
      const res = await fetch(endpoint, { method: 'POST', body });
      const data = await res.json();
      if (!data.success) throw new Error(data.message || 'Import gagal.');
      const errors = Array.isArray(data.errors) && data.errors.length
        ? ` ${data.errors.slice(0, 3).map((item: { line: number; message: string }) => `Baris ${item.line}: ${item.message}`).join(' · ')}`
        : '';
      setMessage(`${label}: ${data.message}${errors}`);
      await Promise.all([loadEmployees(selectedDate), loadMonth(month)]);
    } catch (err: any) {
      setMessage(`${label} gagal: ${err.message}`);
    } finally {
      setImportBusy(false);
      if (shiftImportInputRef.current) shiftImportInputRef.current.value = '';
      if (attendanceImportInputRef.current) attendanceImportInputRef.current.value = '';
    }
  };

  const dayHeaders = Array.from({ length: scheduleDays }, (_, index) => index + 1);
  const filteredEmployees = employees.filter(
    (employee) =>
      (!division || employee.posisi === division) &&
      `${employee.nama} ${employee.phone ?? ''}`
        .toLowerCase()
        .includes(search.toLowerCase())
  );
  const filteredAttendance = attendance.filter(
    (row) =>
      filteredEmployees.some((employee) => employee.id === row.employeeId) &&
      (!attendanceStatus || row.status === attendanceStatus)
  );
  const previewImage = async () => {
    setImageBusy(true);
    setImageUrl('');
    try {
      const response = await fetch(`/api/v1/hris/shifts/month?month=${month}`, {
        cache: 'no-store',
      });
      const data: {
        success?: boolean;
        message?: string;
        employees: MonthlyEmployeeSchedule[];
        days: number;
      } = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Jadwal gagal dimuat.');
      }
      setSchedule(data.employees);
      setScheduleDays(data.days);
      const employeesForImage = scheduleDivision
        ? data.employees.filter(
            (employee) => employee.label === scheduleDivision
          )
        : data.employees;
      const url = URL.createObjectURL(
        await renderShiftPng(
          month,
          employeesForImage,
          holidays.map((holiday) => holiday.date)
        )
      );
      if (!mountedRef.current) {
        URL.revokeObjectURL(url);
        return;
      }
      setImageUrl(url);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Ekspor gagal.');
    } finally {
      setImageBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
        <div>
          <p className="km7-eyebrow">Manajemen tim</p>
          <h2 className="mt-1 text-xl font-extrabold tracking-tight text-on-surface">Karyawan & Shift</h2>
          <p className="text-xs text-on-surface-variant">
            Kelola data karyawan, buat jadwal otomatis satu bulan, dan unduh laporan.
          </p>
        </div>
        <ActionMenu label="Kelola Data">
           <div>
            <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">
              Data Karyawan
            </p>
            <button
              type="button"
              onClick={exportEmployeesCsv}
              className="block w-full rounded-lg px-2 py-2 text-left text-xs font-semibold text-on-surface hover:bg-surface-container"
            >
              Karyawan — CSV
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              disabled={importBusy}
              className="block w-full rounded-lg px-2 py-2 text-left text-xs font-semibold text-on-surface hover:bg-surface-container disabled:opacity-50"
            >
              {importBusy ? 'Mengimpor…' : 'Import Karyawan — CSV'}
            </button>
            <p className="px-2 pb-1 text-[10px] leading-relaxed text-on-surface-variant">
              Kolom: nama, posisi, email, phone, password.
            </p>
            <input
              ref={importInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void importEmployeesCsv(file);
              }}
            />
            <div className="my-1 border-t border-outline-variant" />
            <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">
              Absensi {selectedDate}
            </p>
            <a
              href={`/api/v1/hris/attendance/export?date=${selectedDate}&format=xlsx`}
              className="block rounded-lg px-2 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container"
            >
              Absensi — Excel
            </a>
            <a
              href={`/api/v1/hris/attendance/export?date=${selectedDate}&format=pdf`}
              className="block rounded-lg px-2 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container"
            >
              Absensi — PDF
            </a>
            <button type="button" onClick={() => attendanceImportInputRef.current?.click()} disabled={importBusy} className="block w-full rounded-lg px-2 py-2 text-left text-xs font-semibold text-on-surface hover:bg-surface-container disabled:opacity-50">Import Absensi — CSV</button>
            <input ref={attendanceImportInputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) void importOperationalCsv(file, '/api/v1/hris/attendance/import', 'Import absensi'); }} />
            <div className="my-1 border-t border-outline-variant" />
            <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">
              Jadwal {shortMonth(month)}
            </p>
            <a
              href={`/api/v1/hris/shifts/export?month=${month}&format=xlsx`}
              className="block rounded-lg px-2 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container"
            >
              Jadwal Shift — Excel
            </a>
            <a
              href={`/api/v1/hris/shifts/export?month=${month}&format=pdf`}
              className="block rounded-lg px-2 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container"
            >
              Jadwal Shift — PDF
            </a>
            <button type="button" onClick={() => shiftImportInputRef.current?.click()} disabled={importBusy} className="block w-full rounded-lg px-2 py-2 text-left text-xs font-semibold text-on-surface hover:bg-surface-container disabled:opacity-50">Import Shift — CSV</button>
            <input ref={shiftImportInputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) void importOperationalCsv(file, '/api/v1/hris/shifts/import', 'Import shift'); }} />
          </div>
        </ActionMenu>
      </div>

      <nav aria-label="Modul SDM" className="erp-tabs">
        {([['employees', 'Data Karyawan'], ['schedule', 'Jadwal Shift'], ['attendance', 'Log Absensi']] as const).map(([id, label]) => <button type="button" key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>{label}</button>)}
      </nav>
      {tab !== 'schedule' && <div className="km7-toolbar flex flex-wrap gap-3">
        <label className="min-w-0 flex-1 text-xs">Cari karyawan<input className="km7-field mt-1" value={search} onChange={e => setSearch(e.target.value)} placeholder="Nama / nomor WhatsApp" /></label>
        <label className="min-w-0 flex-1 text-xs">Posisi<select className="km7-field mt-1" value={division} onChange={e => setDivision(e.target.value)}><option value="">Semua posisi</option>{[...new Set(employees.map(e => e.posisi))].map(p => <option key={p}>{p}</option>)}</select></label>
      </div>}

      {tab === 'attendance' && <section className="km7-workspace-panel space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-bold">Log Absensi · {selectedDate}</h3><select aria-label="Status kehadiran" value={attendanceStatus} onChange={e => setAttendanceStatus(e.target.value)} className="km7-field sm:w-auto"><option value="">Semua status</option><option value="PRESENT">Hadir</option><option value="LATE">Terlambat</option><option value="ABSENT">Tidak hadir</option><option value="LEAVE">Cuti</option><option value="HOLIDAY">Libur</option></select></div>
        <p className="text-xs text-muted">Ubah tanggal melalui filter di header. Jam dan foto ditampilkan dari catatan absensi asli.</p>
        <div className="overflow-x-auto"><table className="w-full min-w-[820px] text-left text-xs"><thead><tr>{['Nama', 'Tanggal', 'Shift', 'Masuk (WIB)', 'Pulang (WIB)', 'Status', 'Foto masuk', 'Foto pulang'].map(t => <th className="p-3" key={t}>{t}</th>)}</tr></thead><tbody>
           {filteredAttendance.map(a => <tr key={a.id} className="border-t"><td className="p-3">{a.employeeName || employees.find(e => e.id === a.employeeId)?.nama}</td><td className="p-3">{selectedDate}</td><td className="p-3">{employees.find(e => e.id === a.employeeId)?.shift || '—'}</td><td className="p-3 font-mono">{fmtWibTime(a.clockInAt)}</td><td className="p-3 font-mono">{a.clockOutAt ? fmtWibTime(a.clockOutAt) : '—'}</td><td className="p-3"><div className="flex flex-wrap gap-1"><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${a.status === 'LATE' ? 'bg-amber-100 text-amber-800' : a.status === 'ABSENT' || a.status === 'HOLIDAY' ? 'bg-slate-100 text-slate-600' : a.status === 'LEAVE' ? 'bg-sky-100 text-sky-800' : 'bg-emerald-100 text-emerald-800'}`}>{ATTENDANCE_STATUS[a.status] ?? a.status}</span>{a.scheduleDispute && <span className="rounded-full bg-orange-100 px-2 py-1 text-[10px] font-bold text-orange-800">Jadwal disengketakan</span>}</div></td>{[a.photoUrl, a.clockOutPhotoUrl].map((url, i) => <td className="p-3" key={i}>{url ? <a href={url} target="_blank" rel="noreferrer" className="underline">Lihat foto {i ? 'pulang' : 'masuk'}</a> : '—'}</td>)}</tr>)}
        </tbody></table></div>
         {!filteredAttendance.length && <p className="p-6 text-center text-sm text-muted">{attendance.length ? 'Tidak ada absensi yang cocok dengan filter.' : 'Belum ada absensi pada tanggal ini.'}</p>}
         <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
           <div><h4 className="font-bold text-amber-950">Bukti Perubahan Shift · {selectedDate}</h4><p className="mt-1 text-xs text-amber-800">OCR hanya membantu ekstraksi. Verifikasi manual tidak mengubah jadwal resmi otomatis.</p></div>
           {shiftEvidence.length === 0 ? <p className="text-xs text-amber-800">Belum ada bukti perubahan shift pada tanggal ini.</p> : <div className="space-y-2">{shiftEvidence.map((row) => <div key={row.id} className="flex flex-col gap-3 rounded-xl bg-white p-3 text-xs shadow-sm lg:flex-row lg:items-center lg:justify-between"><div><p className="font-bold text-slate-900">{row.employeeName || 'Karyawan'} <span className="font-normal text-slate-500">· OCR {row.ocrStatus} · review {row.reviewStatus}</span></p><p className="mt-1 text-slate-600">{row.reason}</p><p className="mt-1 text-slate-500">Terbaca: {row.detectedName || '—'} · {row.detectedDivision || '—'} · {row.isOff ? 'OFF' : row.newStartTime && row.newEndTime ? `${row.newStartTime}–${row.newEndTime}` : 'jam tidak terbaca'}{row.messageTime ? ` · pesan ${row.messageTime}` : ''}</p></div><div className="flex shrink-0 flex-wrap gap-2"><a href={row.screenshotUrl} target="_blank" rel="noreferrer" className="rounded-lg border px-3 py-2 font-bold text-slate-700">Lihat screenshot</a>{row.reviewStatus === 'PENDING' && <><button type="button" onClick={() => void reviewShiftEvidence(row.id, 'VERIFIED')} className="rounded-lg bg-emerald-700 px-3 py-2 font-bold text-white">Verifikasi</button><button type="button" onClick={() => void reviewShiftEvidence(row.id, 'REJECTED')} className="rounded-lg bg-red-700 px-3 py-2 font-bold text-white">Tolak</button></>}</div></div>)}</div>}
         </div>
         <details><summary className="cursor-pointer py-3 font-bold">Pengaturan lokasi & koreksi absensi</summary><AttendanceOpsPanel selectedDate={selectedDate} /></details>
      </section>}

      {message && (
        <p className="rounded-xl bg-surface-container px-3 py-2 text-xs text-on-surface-variant">
          {message}
        </p>
      )}

      {tab === 'employees' && <>
      <div className="grid gap-3 sm:grid-cols-2"><KpiCard label="Total karyawan" value={employees.length} /><KpiCard label="Karyawan aktif" value={employees.filter(e => e.status === 'ACTIVE').length} /></div>
      <form
        onSubmit={handleSubmitEmployee}
        className="km7-workspace-panel grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3"
      >
        <h3 className="font-bold sm:col-span-2 xl:col-span-3">{editingId ? 'Edit karyawan' : 'Tambah karyawan'}</h3>
        <label className="grid gap-1 text-xs font-semibold">Nama karyawan
        <input
          value={form.nama}
          onChange={(event) => setForm({ ...form, nama: event.target.value })}
          placeholder="Nama karyawan"
          className="rounded-lg border border-outline-variant/30 bg-surface-container px-3 py-2 text-xs text-on-surface outline-none focus:border-secondary"
        />
        </label>
        <label className="grid gap-1 text-xs font-semibold">WhatsApp (opsional)
        <input
          value={form.phone}
          onChange={(event) => setForm({ ...form, phone: event.target.value })}
          placeholder="No. WhatsApp (opsional, bisa diisi nanti)"
          className="rounded-lg border border-outline-variant/30 bg-surface-container px-3 py-2 text-xs text-on-surface outline-none focus:border-secondary"
        />
        </label>
        <label className="grid gap-1 text-xs font-semibold">Email login
        <input
          type="email"
          value={form.email}
          onChange={(event) => setForm({ ...form, email: event.target.value })}
          placeholder="Email login karyawan"
          className="rounded-lg border border-outline-variant/30 bg-surface-container px-3 py-2 text-xs text-on-surface outline-none focus:border-secondary"
        />
        </label>
        <label className="grid gap-1 text-xs font-semibold">Password (opsional)
        <input
          type="password"
          value={form.password}
          onChange={(event) => setForm({ ...form, password: event.target.value })}
          placeholder={editingId ? 'Password baru (opsional)' : 'Password awal (opsional)'}
          className="rounded-lg border border-outline-variant/30 bg-surface-container px-3 py-2 text-xs text-on-surface outline-none focus:border-secondary"
        />
        </label>
        <label className="grid gap-1 text-xs font-semibold">Posisi / divisi
        <input
          value={form.posisi}
          onChange={(event) => setForm({ ...form, posisi: event.target.value })}
          placeholder="Posisi: Petugas Lapangan / Security"
          className="rounded-lg border border-outline-variant/30 bg-surface-container px-3 py-2 text-xs text-on-surface outline-none focus:border-secondary"
        />
        </label>
        <label className="grid gap-1 text-xs font-semibold">Upah harian (Rp)
        <input
          value={form.dailyRate}
          onChange={(event) =>
            setForm({ ...form, dailyRate: event.target.value.replace(/[^\d]/g, '') })
          }
          inputMode="numeric"
          placeholder="Upah harian (Rp)"
          className="rounded-lg border border-outline-variant/30 bg-surface-container px-3 py-2 text-xs text-on-surface outline-none focus:border-secondary"
        />
        </label>
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={busy}
            className="flex-1 rounded-lg bg-secondary py-2 text-xs font-bold text-on-secondary transition hover:opacity-90 disabled:opacity-50"
          >
            {editingId ? 'Simpan Perubahan' : '+ Tambah Karyawan'}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setForm(EMPTY_FORM);
              }}
              className="rounded-lg bg-surface-container px-3 text-xs font-bold text-on-surface-variant"
            >
              Batal
            </button>
          )}
        </div>
      </form>

      <div className="km7-workspace-panel overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-xs">
          <thead className="border-b border-outline-variant bg-surface-container text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">
            <tr>
              <th className="px-4 py-3">Karyawan</th>
              <th className="px-4 py-3">WhatsApp</th>
              <th className="px-4 py-3">Posisi</th>
              <th className="px-4 py-3">Shift Hari Ini</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant">
            {employees.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-on-surface-variant">
                  {employees.length ? 'Tidak ada karyawan yang cocok dengan filter.' : 'Belum ada karyawan. Tambahkan lewat form di atas.'}
                </td>
              </tr>
            ) : (
              filteredEmployees.map((employee) => {
                return (
                  <tr key={employee.id} className="transition hover:bg-surface-container/40">
                    <td className="px-4 py-3">
                      <span className="font-bold text-on-surface">{employee.nama}</span>
                      <span className="mt-0.5 block text-[10px] text-on-surface-variant">
                        {employee.email || 'Email belum diatur'}
                      </span>
                      <span className="mt-0.5 block text-[10px] text-on-surface-variant">
                        {employee.historyCount > 0
                          ? `${employee.historyCount} riwayat HRIS · gunakan Nonaktifkan`
                          : 'Belum punya riwayat HRIS · boleh dihapus permanen'}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-on-surface-variant">
                      {employee.phone || 'Belum diisi'}
                    </td>
                    <td className="px-4 py-3 text-on-surface-variant">{employee.posisi}</td>
                    <td className="px-4 py-3 font-semibold text-secondary">
                      {employee.shift || 'Libur / belum diatur'}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(employee)}
                        disabled={busy}
                        className={`rounded-full px-2 py-1 text-[10px] font-bold disabled:opacity-50 ${
                          employee.status === 'ACTIVE'
                            ? 'bg-secondary-container text-on-secondary-container'
                            : 'bg-surface-container-high text-on-surface-variant'
                        }`}
                      >
                        {employee.status}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleEdit(employee)}
                          className="rounded-lg px-2 py-1 text-[11px] font-bold text-primary hover:bg-primary-container"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditShift(employee)}
                          className="rounded-lg px-2 py-1 text-[11px] font-bold text-secondary hover:bg-secondary-container"
                        >
                          Atur Shift
                        </button>
                        {employee.status === 'ACTIVE' && (
                          <button
                            type="button"
                            onClick={() => handleArchiveEmployee(employee)}
                            disabled={busy}
                            className="rounded-lg px-2 py-1 text-[11px] font-bold text-error hover:bg-error-container disabled:opacity-50"
                          >
                            Nonaktifkan
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handlePermanentDeleteEmployee(employee)}
                          disabled={busy}
                          title={
                            employee.canDeletePermanently
                              ? 'Hapus permanen karyawan dan akun login'
                              : `Tidak bisa dihapus permanen: sudah punya ${employee.historyCount} riwayat HRIS`
                          }
                          className={`rounded-lg border px-2 py-1 text-[11px] font-bold hover:bg-error-container disabled:opacity-50 ${
                            employee.canDeletePermanently
                              ? 'border-error/30 text-error'
                              : 'border-outline-variant/40 text-on-surface-variant'
                          }`}
                        >
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      </>}
      {tab === 'schedule' && <>
      <div className="space-y-3 rounded-xl border border-outline-variant/20 bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h3 className="text-sm font-bold text-on-surface">Jadwal Bulanan</h3>
            <p className="text-[11px] text-on-surface-variant">
              Jadwal tersimpan per bulan. Generator mengikuti konfigurasi rotasi existing; perubahan manual tetap tersedia.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">
              Bulan
              <input
                type="month"
                disabled={busy || imageBusy}
                value={month}
                onChange={(event) => { setMonth(event.target.value); setImageUrl(''); }}
                className="mt-1 block rounded-lg border border-outline-variant bg-white px-2.5 py-2 text-xs font-semibold text-on-surface outline-none focus:border-secondary"
              />
            </label>
            <label className="text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">
              Divisi
              <select
                aria-label="Filter divisi jadwal"
                value={scheduleDivision}
                onChange={(event) => { setScheduleDivision(event.target.value); setImageUrl(''); }}
                className="mt-1 block rounded-lg border border-outline-variant bg-white px-2.5 py-2 text-xs font-semibold text-on-surface outline-none focus:border-secondary"
              >
                <option value="">Semua divisi</option>
                <option>Petugas Lapangan</option>
                <option>Security</option>
              </select>
            </label>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={busy || !month}
              className="inline-flex items-center gap-1.5 rounded-lg bg-secondary px-3 py-2 text-xs font-bold text-on-secondary transition hover:opacity-90 disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
              {busy ? 'Memproses...' : 'Generate Jadwal Otomatis'}
            </button>
            <button type="button" className="erp-primary-button" disabled={busy || imageBusy || !month} onClick={() => void previewImage()}>{imageBusy ? 'Menyiapkan PNG…' : 'Preview & Download Gambar Jadwal'}</button>
          </div>
        </div>

        {imageUrl && <div className="space-y-3 rounded-xl border p-3"><a href={imageUrl} download={`KM7-Work-Schedule-${month}${scheduleDivision ? `-${scheduleDivision === 'Petugas Lapangan' ? 'Lapangan' : 'Security'}` : ''}.png`} className="erp-primary-button">Unduh PNG resolusi tinggi</a><img src={imageUrl} alt={`Preview jadwal tersimpan ${month}${scheduleDivision ? ` divisi ${scheduleDivision}` : ''}`} className="h-auto w-full" /></div>}

        <div className="flex flex-wrap items-center gap-3 text-[10px] text-on-surface-variant">
          <span className="font-semibold uppercase tracking-wide">Keterangan:</span>
          {[
            ['P', 'Pagi'],
            ['S', 'Siang'],
            ['So', 'Sore'],
            ['M', 'Malam'],
            ['—', 'Libur / belum dijadwalkan'],
          ].map(([code, label]) => (
            <span key={code} className="inline-flex items-center gap-1">
              <span className={`inline-flex h-5 min-w-5 items-center justify-center rounded border px-1 font-bold ${shiftColorClass(code)}`}>
                {code}
              </span>
              {label}
            </span>
          ))}
          <span className="inline-flex items-center gap-1">
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-red-200 bg-red-100 px-1 font-bold text-red-800">!</span>
            Minggu / hari libur nasional
          </span>
        </div>
        <div className="grid gap-2 rounded-xl border border-outline-variant/20 bg-white p-3 text-[11px] text-on-surface-variant sm:grid-cols-2">
          {(['LAPANGAN', 'SECURITY'] as const).map(role => <p key={role}><strong>{role === 'LAPANGAN' ? 'Petugas Lapangan' : 'Security'}: </strong>{patternForRole(role).map(s => s ? `${s.label} ${s.startTime}–${s.endTime}` : 'Libur').join(' → ')}</p>)}
        </div>

        {schedule.length === 0 || !hasAnyShift ? (
          <p className="rounded-lg border border-dashed border-outline-variant p-6 text-center text-xs text-on-surface-variant">
            Belum ada jadwal untuk {shortMonth(month)}. Klik Generate Jadwal Otomatis.
          </p>
        ) : (
          <div className="space-y-5">
            {(['Lapangan', 'Security'] as const).map((group) => {
              const rows = groupedSchedule[group];
              const division = group === 'Lapangan' ? 'Petugas Lapangan' : 'Security';
              if (rows.length === 0 || (scheduleDivision && division !== scheduleDivision)) return null;
              return (
                <div key={group}>
                  <div className="mb-2 flex items-center gap-2">
                    <span className="rounded-full bg-surface-container px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">
                      {group === 'Security' ? 'Security' : 'Petugas Lapangan'}
                    </span>
                    <span className="text-[11px] text-on-surface-variant">{rows.length} karyawan</span>
                  </div>
                  <div className="overflow-x-auto rounded-lg border border-outline-variant">
                    <table className="min-w-max text-center text-[10px]">
                      <thead>
                        <tr className="bg-surface-container">
                          <th className="sticky left-0 z-10 min-w-[160px] border-r border-outline-variant bg-surface-container px-3 py-2 text-left font-bold text-on-surface">
                            Karyawan
                          </th>
                          {dayHeaders.map((day) => {
                            const date = dateInMonth(month, day);
                            const holiday = holidayByDate.get(date);
                            const weekend = new Date(`${date}T00:00:00Z`).getUTCDay() === 0;
                            return (
                              <th
                                key={day}
                                title={holiday || (weekend ? 'Minggu' : undefined)}
                                className={`min-w-[32px] border-r border-outline-variant px-1 py-2 font-bold last:border-r-0 ${holiday || weekend ? 'bg-red-100 text-red-800' : 'text-on-surface-variant'}`}
                              >
                                <span className="block">{new Date(`${date}T00:00:00Z`).toLocaleDateString('id-ID', { weekday: 'short', timeZone: 'UTC' })}</span>{String(day).padStart(2, '0')}
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((employee) => {
                          const shiftByDate = new Map(employee.shifts.map((shift) => [shift.date, shift]));
                          return (
                            <tr key={employee.id} className="border-t border-outline-variant">
                              <td className="sticky left-0 z-10 border-r border-outline-variant bg-white px-3 py-2 text-left font-semibold text-on-surface">
                                {employee.nama}
                              </td>
                              {dayHeaders.map((day) => {
                                const date = dateInMonth(month, day);
                                const shift = shiftByDate.get(date);
                                const code = savedShiftCode(shift);
                                const holiday = holidayByDate.get(date);
                                return (
                                  <td
                                    key={date}
                                    className={`border-r border-outline-variant p-1 last:border-r-0 ${holiday ? 'bg-red-50' : ''}`}
                                    title={
                                      shift
                                        ? `${date} · ${shift.startTime}–${shift.endTime}${holiday ? ` · ${holiday}` : ''}`
                                        : `${date} · Libur${holiday ? ` · ${holiday}` : ''}`
                                    }
                                  >
                                    <span className="inline-flex items-center gap-0.5">
                                      <button
                                        type="button"
                                        onClick={() => startEditShift(employee, shift)}
                                        className={`inline-flex h-6 min-w-6 items-center justify-center rounded border px-1 font-bold ${shiftColorClass(code)}`}
                                        aria-label={`Atur shift ${employee.nama} pada ${date}`}
                                      >
                                        {code}
                                      </button>
                                      {shift && (
                                        <button
                                          type="button"
                                          onClick={(event) => {
                                            event.stopPropagation();
                                            void handleDeleteShiftFor(employee, date);
                                          }}
                                          disabled={busy}
                                          title={`Hapus shift ${date}`}
                                          aria-label={`Hapus shift ${employee.nama} pada ${date}`}
                                          className="inline-flex h-5 w-5 items-center justify-center rounded text-[11px] font-bold text-error hover:bg-error-container disabled:opacity-40"
                                        >
                                          ×
                                        </button>
                                      )}
                                    </span>
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <details
        id="manual-shift-form"
        open={manualOpen}
        onToggle={(event) => setManualOpen(event.currentTarget.open)}
        className="rounded-xl border border-outline-variant/20 bg-white p-4"
      >
        <summary className="flex cursor-pointer list-none items-center gap-1.5 text-xs font-bold text-on-surface">
          <span className="material-symbols-outlined text-[17px]">edit_calendar</span>
          Atur / Perbaiki Shift Manual
          <span className="material-symbols-outlined ml-auto text-[17px]">expand_more</span>
        </summary>
        <form onSubmit={handleSaveShift} className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
          <select
            value={shiftForm.employeeId}
            onChange={(event) => setShiftForm({ ...shiftForm, employeeId: event.target.value })}
            className="rounded-lg border border-outline-variant bg-surface-container px-2.5 py-2 text-xs text-on-surface lg:col-span-2"
          >
            <option value="">Pilih karyawan</option>
            {employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.nama}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={shiftForm.date}
            onChange={(event) => setShiftForm({ ...shiftForm, date: event.target.value })}
            className="rounded-lg border border-outline-variant bg-surface-container px-2.5 py-2 text-xs text-on-surface"
          />
          <input
            type="time"
            value={shiftForm.startTime}
            onChange={(event) => setShiftForm({ ...shiftForm, startTime: event.target.value })}
            className="rounded-lg border border-outline-variant bg-surface-container px-2.5 py-2 text-xs text-on-surface"
          />
          <input
            type="time"
            value={shiftForm.endTime}
            onChange={(event) => setShiftForm({ ...shiftForm, endTime: event.target.value })}
            className="rounded-lg border border-outline-variant bg-surface-container px-2.5 py-2 text-xs text-on-surface"
          />
          <input
            value={shiftForm.notes}
            onChange={(event) => setShiftForm({ ...shiftForm, notes: event.target.value })}
            placeholder="Catatan (opsional)"
            className="rounded-lg border border-outline-variant bg-surface-container px-2.5 py-2 text-xs text-on-surface"
          />
          <div className="flex gap-2 sm:col-span-2 lg:col-span-6">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-secondary px-3 py-2 text-xs font-bold text-on-secondary disabled:opacity-50"
            >
              Simpan Shift
            </button>
            <button
              type="button"
              onClick={handleDeleteShift}
              disabled={busy}
              className="rounded-lg bg-error-container px-3 py-2 text-xs font-bold text-on-error-container disabled:opacity-50"
            >
              Hapus Shift
            </button>
          </div>
        </form>
      </details>
      </>}

    </div>
  );
}
