'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { signOut } from 'next-auth/react';
import { determineSlotColor } from '@/modules/calendar/color-logic';
import type { TransactionExportRow } from '@/lib/types';
import AiPanel from './ai-panel';

interface SlotData {
  hour: number;
  status: 'AVAILABLE' | 'BOOKED' | 'BLOCKED';
  bookedBy?: string;
  price?: number;
}

const SEED_DATE = '2026-10-14';

/** Bentuk slot yang dikirim API kalender. */
interface ApiSlot {
  hour: number;
  status: 'AVAILABLE' | 'BOOKED' | 'BLOCKED';
  bookedBy?: string;
  price?: number;
}

/** Bentuk data karyawan & absensi dari API HRIS. */
interface EmployeeRow {
  id: string;
  nama: string;
  posisi: string;
  phone: string;
  status: string;
  shift: string;
}

interface AttendanceRow {
  id: string;
  employeeId: string;
  employeeName?: string;
  clockInAt: string;
  clockOutAt?: string;
  photoUrl: string;
  status: string;
}

/** Status pengirim WhatsApp dari `/api/v1/wa/status`. */
interface WaStatusInfo {
  provider: string;
  connected: boolean | null;
  message: string;
  hasQr?: boolean;
  me?: string | null;
}

/** Baris log sinkronisasi dari `/api/v1/automation/logs`. */
interface SyncLogRow {
  id: string;
  event: string;
  targetHost: string | null;
  ok: boolean;
  httpStatus: number | null;
  attempts: number;
  durationMs: number | null;
  message: string | null;
  createdAt: string;
}

interface SyncInfo {
  configured: { bookingPaid: boolean; externalRevenue: boolean; sheets?: boolean };
  enabled?: { waBotEnabled: boolean; sheetsSyncEnabled: boolean };
  stats: { total: number; failed: number };
  pending?: { revenue: number; expense: number };
  logs: SyncLogRow[];
}

/** Sakelar layanan dari `/api/v1/admin/services`. */
interface ServiceSettingsInfo {
  waBotEnabled: boolean;
  sheetsSyncEnabled: boolean;
}

/** Ringkasan keuangan harian dari `/api/v1/analytics/summary`. */
interface FinanceSummary {
  totalBookingRevenue: number;
  totalExternalRevenue: { parking: number; others: number; total: number };
  grandTotal: number;
  totalExpense: number;
  netBalance: number;
  bookingCount: number;
}

/** Baris pengeluaran dari `/api/v1/analytics/expenses`. */
interface ExpenseRow {
  id: string;
  tanggal: string;
  kategori: string;
  deskripsi: string;
  nominal: number;
  metode: string;
  status: string;
  aktor: string | null;
  bukti: string | null;
}

/** Ulasan dari `/api/v1/reviews?scope=admin`. */
interface ReviewRow {
  id: string;
  bookingId: string | null;
  nama: string;
  rating: number;
  komentar: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  source: string;
  createdAt: string;
  reviewedBy: string | null;
}

/** Baris audit log dari `/api/v1/audit`. */
interface AuditRow {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  actorName: string | null;
  actorRole: string | null;
  metadata: unknown;
  ip: string | null;
  createdAt: string;
}

/** Booking tanggal terpilih dari `/api/v1/bookings?scope=admin`. */
interface AdminBookingRow {
  id: string;
  bookingCode: string;
  fieldCode: 'A' | 'B';
  fieldName: string;
  date: string;
  startHour: number;
  endHour: number;
  totalAmount: number;
  status: string;
  customerName: string;
  customerPhone: string;
  paymentStatus: string | null;
  paymentMethod: string | null;
  proofUrl: string | null;
  manualNote: string | null;
  confirmedBy: string | null;
}

/** Hari libur dari `/api/v1/holidays`. */
interface HolidayRow {
  id: string;
  date: string;
  name: string;
}

const fmtWibTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
  });

/** Blok shimmer untuk keadaan memuat (pengganti teks "memuat…" yang tidak jelas). */
function Skeleton({ className = '' }: { className?: string }) {
  return <span className={`block animate-pulse rounded-md bg-surface-container-high ${className}`} />;
}

export default function AdminDashboardPage() {
  // Tanggal yang dipilih di kalender (default: tanggal data contoh)
  const [selectedDate, setSelectedDate] = useState(SEED_DATE);
  // Periode ringkasan keuangan: harian, 7 hari terakhir, atau bulan berjalan.
  const [summaryPeriod, setSummaryPeriod] = useState<'DAILY' | 'WEEKLY' | 'MONTHLY'>('DAILY');

  // Slot Lapangan A & B + keuangan — semuanya diambil dari API (PostgreSQL)
  const [slotsFieldA, setSlotsFieldA] = useState<SlotData[]>([]);
  const [slotsFieldB, setSlotsFieldB] = useState<SlotData[]>([]);
  const [parkingRevenue, setParkingRevenue] = useState(0);
  const [recentTransactions, setRecentTransactions] = useState<TransactionExportRow[]>([]);
  const [financeSummary, setFinanceSummary] = useState<FinanceSummary | null>(null);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [newExpense, setNewExpense] = useState({
    kategori: 'OPERASIONAL',
    deskripsi: '',
    nominal: '',
    metode: 'TUNAI',
  });
  const [expenseMessage, setExpenseMessage] = useState('');
  const [expenseProof, setExpenseProof] = useState<File | null>(null);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [reviewStatus, setReviewStatus] = useState<'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL'>(
    'PENDING'
  );
  const [reviewNotice, setReviewNotice] = useState('');
  const [auditRows, setAuditRows] = useState<AuditRow[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [adminBookings, setAdminBookings] = useState<AdminBookingRow[]>([]);
  const [bookingNotice, setBookingNotice] = useState('');
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [rescheduleForm, setRescheduleForm] = useState({ date: '', startHour: 19, endHour: 21 });
  const [paymentConfirmId, setPaymentConfirmId] = useState<string | null>(null);
  const [manualPayment, setManualPayment] = useState({ method: 'TRANSFER', note: '', proof: null as File | null });
  const [holidays, setHolidays] = useState<HolidayRow[]>([]);
  const [newHoliday, setNewHoliday] = useState({ date: '', name: '' });
  const [holidayNotice, setHolidayNotice] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRow[]>([]);
  const [newEmp, setNewEmp] = useState({ nama: '', phone: '', posisi: '' });
  const [empMessage, setEmpMessage] = useState('');
  // Form atur shift: hanya satu karyawan yang diedit pada satu waktu.
  const [shiftEditor, setShiftEditor] = useState<{
    employeeId: string;
    date: string;
    startTime: string;
    endTime: string;
    notes: string;
  } | null>(null);

  // Muat kalender + ringkasan keuangan + daftar transaksi + HRIS dari server.
  const loadDashboard = useCallback(async (date: string) => {
    setIsLoading(true);
    try {
      // Bangun query ringkasan sesuai periode terpilih.
      let summaryQuery = `date=${date}`;
      if (summaryPeriod !== 'DAILY') {
        const end = new Date(`${date}T00:00:00.000Z`);
        const start =
          summaryPeriod === 'WEEKLY'
            ? new Date(end.getTime() - 6 * 86_400_000)
            : new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 1));
        const iso = (d: Date) => d.toISOString().slice(0, 10);
        summaryQuery = `start=${iso(start)}&end=${iso(end)}&period=${summaryPeriod}`;
      }

      const [calRes, sumRes, txRes, empRes, attRes, expRes, bookRes, holRes] = await Promise.all([
        fetch(`/api/v1/calendar?date=${date}`),
        fetch(`/api/v1/analytics/summary?${summaryQuery}`),
        fetch(`/api/v1/analytics/transactions?date=${date}`),
        fetch(`/api/v1/hris/employees?date=${date}`),
        fetch(`/api/v1/hris/attendance?date=${date}`),
        fetch(`/api/v1/analytics/expenses?date=${date}`),
        fetch(`/api/v1/bookings?scope=admin&date=${date}`),
        fetch(`/api/v1/holidays`),
      ]);
      const cal = await calRes.json();
      const sum = await sumRes.json();
      const tx = await txRes.json();
      const emp = await empRes.json();
      const att = await attRes.json();
      const exp = await expRes.json();
      const book = await bookRes.json();
      const hol = await holRes.json();

      const toSlots = (arr: ApiSlot[]): SlotData[] =>
        arr.map((s) => ({ hour: s.hour, status: s.status, bookedBy: s.bookedBy, price: s.price }));

      if (cal?.success) {
        setSlotsFieldA(toSlots(cal.lapanganA.slots));
        setSlotsFieldB(toSlots(cal.lapanganB.slots));
      }
      if (sum?.success) {
        setFinanceSummary(sum.summary as FinanceSummary);
        setParkingRevenue(sum.summary.totalExternalRevenue.parking);
      }
      if (tx?.success) setRecentTransactions(tx.rows as TransactionExportRow[]);
      if (exp?.success) setExpenses(exp.rows as ExpenseRow[]);
      if (book?.success) setAdminBookings(book.bookings as AdminBookingRow[]);
      if (hol?.success) setHolidays(hol.rows as HolidayRow[]);
      if (emp?.success) setEmployees(emp.employees as EmployeeRow[]);
      if (att?.success) setAttendance(att.attendance as AttendanceRow[]);
    } finally {
      setIsLoading(false);
    }
  }, [summaryPeriod]);

  useEffect(() => {
    loadDashboard(selectedDate);
  }, [selectedDate, loadDashboard]);

  // Tab aktif
  const [activeTab, setActiveTab] = useState<
    'CALENDAR' | 'FINANCE' | 'HRIS' | 'WA_SIMULATOR' | 'AI' | 'REVIEWS' | 'AUDIT'
  >('CALENDAR');

  // Simulator WhatsApp
  const [waChatInput, setWaChatInput] = useState('Parkir Malam: 150000');
  const [waStatus, setWaStatus] = useState<WaStatusInfo | null>(null);
  const [showGatewayQr, setShowGatewayQr] = useState(false);
  const [qrNonce, setQrNonce] = useState(0);
  const [qrBusy, setQrBusy] = useState(false);
  const [syncInfo, setSyncInfo] = useState<SyncInfo | null>(null);
  const [syncTesting, setSyncTesting] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncNotice, setSyncNotice] = useState('');
  const [serviceSettings, setServiceSettings] = useState<ServiceSettingsInfo | null>(null);
  const [serviceBusy, setServiceBusy] = useState<'wa' | 'sheets' | null>(null);
  const [serviceNotice, setServiceNotice] = useState('');
  const [waChatLogs, setWaChatLogs] = useState<Array<{ sender: 'user' | 'bot'; text: string; time: string }>>([
    {
      sender: 'bot',
      text: 'Halo! Saya KM7 Arena Bot. Silakan kirim pertanyaan jadwal booking atau laporan setoran parkir karyawan.',
      time: '08:00',
    },
  ]);

  // Cek status pengirim WhatsApp (console / baileys / cloud-api) secara berkala.
  useEffect(() => {
    let cancelled = false;
    const loadWaStatus = () => {
      fetch('/api/v1/wa/status')
        .then((r) => r.json())
        .then((d) => {
          if (!cancelled) setWaStatus(d);
        })
        .catch(() => {
          if (!cancelled) {
            setWaStatus({
              provider: '—',
              connected: false,
              message: 'Gagal memeriksa status WhatsApp.',
            });
          }
        });
    };

    loadWaStatus();
    const timer = window.setInterval(loadWaStatus, 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  // Muat riwayat sinkronisasi n8n / Google Sheets.
  const loadSync = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/automation/logs?limit=5');
      const data = await res.json();
      if (data.success) setSyncInfo(data as SyncInfo);
    } catch {
      /* diabaikan: panel sinkronisasi bersifat informasi */
    }
  }, []);

  useEffect(() => {
    loadSync();
  }, [loadSync]);

  // Muat sakelar layanan (bot WA & Google Sheets) yang hanya bisa diubah Admin.
  const loadServiceSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/admin/services');
      const data = await res.json();
      if (data.success) setServiceSettings(data.settings as ServiceSettingsInfo);
    } catch {
      /* diabaikan: panel kontrol bersifat informasi */
    }
  }, []);

  useEffect(() => {
    loadServiceSettings();
  }, [loadServiceSettings]);

  const handleToggleService = async (kind: 'wa' | 'sheets') => {
    const key = kind === 'wa' ? 'waBotEnabled' : 'sheetsSyncEnabled';
    const next = !(serviceSettings?.[key] ?? false);
    setServiceBusy(kind);
    setServiceNotice('');
    try {
      const res = await fetch('/api/v1/admin/services', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [key]: next }),
      });
      const data = await res.json();
      if (data.success) {
        setServiceSettings(data.settings as ServiceSettingsInfo);
        setServiceNotice(data.message ?? 'Pengaturan diperbarui.');
        await loadSync();
      } else {
        setServiceNotice(data.message ?? 'Gagal memperbarui pengaturan.');
      }
    } catch (err: any) {
      setServiceNotice(`Gagal: ${err.message}`);
    } finally {
      setServiceBusy(null);
    }
  };

  // Minta gateway membuat QR baru, lalu tampilkan. Hanya bisa dipicu Admin login.
  const handleRefreshQr = async () => {
    setQrBusy(true);
    setServiceNotice('');
    try {
      const res = await fetch('/api/v1/admin/wa-gateway/qr', { method: 'POST' });
      const data = await res.json();
      setServiceNotice(data.message ?? 'Permintaan QR selesai.');
      if (data.success || data.hasQr) {
        setShowGatewayQr(true);
        setQrNonce((n) => n + 1);
      }
    } catch (err: any) {
      setServiceNotice(`Gagal membuat QR: ${err.message}`);
    } finally {
      setQrBusy(false);
    }
  };

  // Dorong ledger + pengeluaran yang belum tersinkron ke Google Sheets.
  const handleSyncSheets = async () => {
    setSyncBusy(true);
    setSyncNotice('');
    try {
      const res = await fetch('/api/v1/analytics/sync', { method: 'POST' });
      const data = await res.json();
      setSyncNotice(data.message ?? 'Selesai.');
      await loadSync();
    } catch (err: any) {
      setSyncNotice(`Gagal: ${err.message}`);
    } finally {
      setSyncBusy(false);
    }
  };

  // Kirim satu event contoh ke webhook n8n (uji koneksi).
  const handleTestWebhook = async () => {
    setSyncTesting(true);
    setSyncNotice('');
    try {
      const res = await fetch('/api/v1/automation/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: 'BOOKING_PAID' }),
      });
      const data = await res.json();
      setSyncNotice(data?.result?.message ?? data?.message ?? 'Selesai.');
      await loadSync();
    } catch (err: any) {
      setSyncNotice(`Gagal menguji webhook: ${err.message}`);
    } finally {
      setSyncTesting(false);
    }
  };

  // Apakah pipeline Google Sheets sudah aktif (webhook terisi + sakelar Admin).
  const n8nActive = Boolean(
    syncInfo?.configured.sheets && syncInfo?.enabled?.sheetsSyncEnabled
  );

  // PRD v2 §7: pendapatan dihitung dari ledger transaksi LUNAS, bukan slot BOOKED.
  const totalBookingRev = financeSummary?.totalBookingRevenue ?? 0;
  const grandTotalRev = financeSummary?.grandTotal ?? 0;
  const totalExpense = financeSummary?.totalExpense ?? 0;
  const netBalance = financeSummary?.netBalance ?? 0;

  // Okupansi & staf dihitung dari data nyata (sebelumnya angka contoh hardcoded).
  const occupiedCount = slotsFieldA
    .concat(slotsFieldB)
    .filter((s) => s.status !== 'AVAILABLE').length;
  const totalSlots = slotsFieldA.length + slotsFieldB.length;
  const occupancyPct = totalSlots > 0 ? Math.round((occupiedCount / totalSlots) * 100) : 0;
  const bookedA = slotsFieldA.filter((s) => s.status === 'BOOKED').length;
  const bookedB = slotsFieldB.filter((s) => s.status === 'BOOKED').length;

  const activeStaff = employees.filter((e) => e.status === 'ACTIVE').length;
  const attendedToday = attendance.length;

  // Toggle blokir/buka slot lewat API (tersimpan ke database).
  const handleToggleSlot = async (field: 'A' | 'B', hour: number) => {
    const slots = field === 'A' ? slotsFieldA : slotsFieldB;
    const slot = slots.find((s) => s.hour === hour);
    if (!slot || slot.status === 'BOOKED') return; // booking asli tidak diubah dari sini

    await fetch('/api/v1/calendar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        field,
        date: selectedDate,
        hour,
        action: slot.status === 'BLOCKED' ? 'UNBLOCK' : 'BLOCK',
        reason: 'Blokir Admin',
      }),
    });
    await loadDashboard(selectedDate);
  };

  // Catat pengeluaran operasional (PRD v2 §7).
  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setExpenseMessage('');
    const nominal = Number(String(newExpense.nominal).replace(/[^\d]/g, ''));
    if (!newExpense.deskripsi.trim() || !nominal) {
      setExpenseMessage('Deskripsi dan nominal wajib diisi.');
      return;
    }
    try {
      let bukti: string | undefined;
      if (expenseProof) {
        const fd = new FormData();
        fd.append('file', expenseProof);
        fd.append('folder', 'expenses');
        const up = await fetch('/api/v1/uploads', { method: 'POST', body: fd });
        const upData = await up.json();
        if (!upData.success) {
          setExpenseMessage(upData.message ?? 'Gagal mengunggah bukti.');
          return;
        }
        bukti = upData.url as string;
      }

      const res = await fetch('/api/v1/analytics/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kategori: newExpense.kategori,
          deskripsi: newExpense.deskripsi.trim(),
          nominal,
          metode: newExpense.metode,
          tanggal: selectedDate,
          bukti,
        }),
      });
      const data = await res.json();
      setExpenseMessage(data.message ?? (data.success ? 'Pengeluaran tersimpan.' : 'Gagal menyimpan.'));
      if (data.success) {
        setNewExpense({ kategori: 'OPERASIONAL', deskripsi: '', nominal: '', metode: 'TUNAI' });
        setExpenseProof(null);
        await loadDashboard(selectedDate);
      }
    } catch (err: any) {
      setExpenseMessage(`Gagal menyimpan: ${err.message}`);
    }
  };

  // Hapus pengeluaran (koreksi salah input admin).
  const handleDeleteExpense = async (id: string) => {
    await fetch(`/api/v1/analytics/expenses?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    await loadDashboard(selectedDate);
  };

  // Batalkan booking (admin) — slot dilepas, refund tercatat bila sudah lunas.
  const handleCancelBooking = async (b: AdminBookingRow) => {
    if (
      !window.confirm(
        `Batalkan ${b.bookingCode}?\nSlot akan dilepas dan refund dicatat di ledger bila booking sudah lunas.`
      )
    ) {
      return;
    }

    setBookingNotice('');
    try {
      const res = await fetch(`/api/v1/bookings/${encodeURIComponent(b.bookingCode)}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Dibatalkan admin' }),
      });
      const data = await res.json();
      setBookingNotice(data.message ?? (data.success ? 'Booking dibatalkan.' : 'Gagal membatalkan.'));
      await loadDashboard(selectedDate);
    } catch (err: any) {
      setBookingNotice(`Gagal: ${err.message}`);
    }
  };

  // Pindahkan jadwal booking (admin).
  const handleRescheduleBooking = async (e: React.FormEvent, b: AdminBookingRow) => {
    e.preventDefault();
    setBookingNotice('');
    try {
      const res = await fetch(`/api/v1/bookings/${encodeURIComponent(b.bookingCode)}/reschedule`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rescheduleForm),
      });
      const data = await res.json();
      setBookingNotice(data.message ?? (data.success ? 'Jadwal dipindahkan.' : 'Gagal memindahkan.'));
      if (data.success) {
        setRescheduleId(null);
        await loadDashboard(selectedDate);
      }
    } catch (err: any) {
      setBookingNotice(`Gagal: ${err.message}`);
    }
  };

  // Konfirmasi pembayaran manual: upload bukti opsional, lalu tandai lunas.
  const handleConfirmManualPayment = async (e: React.FormEvent, b: AdminBookingRow) => {
    e.preventDefault();
    setBookingNotice('');
    try {
      let proofUrl: string | undefined;
      if (manualPayment.proof) {
        const form = new FormData();
        form.append('file', manualPayment.proof);
        form.append('folder', 'payments');
        const upload = await fetch('/api/v1/uploads', { method: 'POST', body: form });
        const uploaded = await upload.json();
        if (!uploaded.success) throw new Error(uploaded.message || 'Gagal mengunggah bukti pembayaran.');
        proofUrl = uploaded.url;
      }

      const res = await fetch(`/api/v1/bookings/${encodeURIComponent(b.bookingCode)}/confirm-payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentMethod: manualPayment.method, proofUrl, note: manualPayment.note }),
      });
      const data = await res.json();
      setBookingNotice(data.message ?? (data.success ? 'Pembayaran dikonfirmasi.' : 'Gagal mengonfirmasi.'));
      if (data.success) {
        setPaymentConfirmId(null);
        setManualPayment({ method: 'TRANSFER', note: '', proof: null });
        await loadDashboard(selectedDate);
      }
    } catch (err: any) {
      setBookingNotice(`Gagal: ${err.message}`);
    }
  };

  // Tambah hari libur → tarif WEEKEND_HOLIDAY berlaku pada tanggal itu.
  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    setHolidayNotice('');
    try {
      const res = await fetch('/api/v1/holidays', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newHoliday),
      });
      const data = await res.json();
      if (!data.success) {
        setHolidayNotice(data.message ?? 'Gagal menyimpan hari libur.');
        return;
      }
      setNewHoliday({ date: '', name: '' });
      setHolidayNotice('Hari libur tersimpan. Tarif tanggal tersebut otomatis memakai tarif libur.');
      await loadDashboard(selectedDate);
    } catch (err: any) {
      setHolidayNotice(`Gagal: ${err.message}`);
    }
  };

  const handleDeleteHoliday = async (id: string) => {
    if (!window.confirm('Hapus hari libur ini? Tanggal kembali memakai tarif normal.')) return;
    setHolidayNotice('');
    try {
      const res = await fetch(`/api/v1/holidays?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      setHolidayNotice(data.success ? 'Hari libur dihapus.' : (data.message ?? 'Gagal menghapus.'));
      if (data.success) await loadDashboard(selectedDate);
    } catch (err: any) {
      setHolidayNotice(`Gagal: ${err.message}`);
    }
  };

  // Muat antrean ulasan (verifikasi admin).
  const loadReviews = useCallback(async (status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL') => {
    try {
      const res = await fetch(`/api/v1/reviews?scope=admin&status=${status}`);
      const data = await res.json();
      if (data.success) setReviews(data.reviews as ReviewRow[]);
    } catch {
      /* diabaikan */
    }
  }, []);

  // Muat audit log.
  const loadAudit = useCallback(async () => {
    setAuditLoading(true);
    try {
      const res = await fetch('/api/v1/audit?limit=80');
      const data = await res.json();
      if (data.success) setAuditRows(data.rows as AuditRow[]);
    } catch {
      /* diabaikan */
    } finally {
      setAuditLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'REVIEWS') loadReviews(reviewStatus);
    if (activeTab === 'AUDIT') loadAudit();
  }, [activeTab, reviewStatus, loadReviews, loadAudit]);

  // Setujui / tolak / kembalikan ke antrean.
  const handleSetReviewStatus = async (id: string, status: 'APPROVED' | 'REJECTED' | 'PENDING') => {
    setReviewNotice('');
    try {
      const res = await fetch(`/api/v1/reviews/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      setReviewNotice(data.message ?? (data.success ? 'Status ulasan diperbarui.' : 'Gagal.'));
      await loadReviews(reviewStatus);
      await loadAudit();
    } catch (err: any) {
      setReviewNotice(`Gagal: ${err.message}`);
    }
  };

  const handleDeleteReview = async (id: string) => {
    await fetch(`/api/v1/reviews/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await loadReviews(reviewStatus);
    await loadAudit();
  };

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmp.nama || !newEmp.phone || !newEmp.posisi) return;
    setEmpMessage('');
    const res = await fetch('/api/v1/hris/employees', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newEmp),
    });
    const data = await res.json();
    setEmpMessage(data.message || '');
    if (data.success) {
      setNewEmp({ nama: '', phone: '', posisi: '' });
      await loadDashboard(selectedDate);
    }
  };

  // Aktif/nonaktifkan karyawan.
  const handleToggleEmployee = async (emp: EmployeeRow) => {
    await fetch(`/api/v1/hris/employees/${emp.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: emp.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' }),
    });
    await loadDashboard(selectedDate);
  };

  // Simpan shift karyawan pada tanggal yang sedang dilihat.
  const handleSaveShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shiftEditor) return;
    setEmpMessage('');
    const res = await fetch('/api/v1/hris/shifts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        employeeId: shiftEditor.employeeId,
        date: shiftEditor.date,
        startTime: shiftEditor.startTime,
        endTime: shiftEditor.endTime,
        notes: shiftEditor.notes || undefined,
      }),
    });
    const data = await res.json();
    setEmpMessage(data.message || (data.success ? 'Shift disimpan.' : 'Gagal menyimpan shift.'));
    if (data.success) {
      setShiftEditor(null);
      await loadDashboard(selectedDate);
    }
  };

  // Hapus shift pada tanggal yang sedang dilihat.
  const handleDeleteShift = async (employeeId: string) => {
    setEmpMessage('');
    const res = await fetch(
      `/api/v1/hris/shifts?employeeId=${encodeURIComponent(employeeId)}&date=${selectedDate}`,
      { method: 'DELETE' }
    );
    const data = await res.json();
    setEmpMessage(data.message || (data.success ? 'Shift dihapus.' : 'Gagal menghapus shift.'));
    if (data.success) await loadDashboard(selectedDate);
  };

  // Peta absensi per karyawan (untuk tab HRIS).
  const attendanceByEmployee = new Map(attendance.map((a) => [a.employeeId, a]));

  // Unduh berkas dari endpoint server (Content-Disposition sudah diatur server).
  const triggerDownload = (url: string) => {
    const link = document.createElement('a');
    link.href = url;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Export laporan keuangan (CSV / Excel / PDF) sesuai periode ringkasan.
  const handleExportFinance = (format: 'csv' | 'xlsx' | 'pdf') => {
    const end = new Date(`${selectedDate}T00:00:00.000Z`);
    const start =
      summaryPeriod === 'WEEKLY'
        ? new Date(end.getTime() - 6 * 86_400_000)
        : summaryPeriod === 'MONTHLY'
          ? new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 1))
          : end;
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    triggerDownload(
      `/api/v1/analytics/export?start=${iso(start)}&end=${iso(end)}&format=${format}`
    );
  };

  // Export rekap absensi (Excel / PDF).
  const handleExportAttendance = (format: 'xlsx' | 'pdf') => {
    triggerDownload(`/api/v1/hris/attendance/export?date=${selectedDate}&format=${format}`);
  };

  // Kirim pesan ke WA agent/database asli tanpa mengirim chat keluar ke WA.
  const handleSendWaSim = async () => {
    if (!waChatInput.trim()) return;

    const userMsg = waChatInput;
    const nowTime = new Date().toLocaleTimeString('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
    });

    setWaChatLogs((prev) => [...prev, { sender: 'user', text: userMsg, time: nowTime }]);
    setWaChatInput('');

    const history = waChatLogs
      .slice(-10)
      .map((log) => ({
        role: log.sender === 'user' ? ('user' as const) : ('assistant' as const),
        content: log.text,
      }));

    try {
      const res = await fetch('/api/v1/wa/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageText: userMsg, history }),
      });
      const data = await res.json();
      setWaChatLogs((prev) => [
        ...prev,
        { sender: 'bot', text: data.reply ?? data.message ?? 'Maaf, terjadi gangguan saat memproses pesan.', time: nowTime },
      ]);
      if (data.success) await loadDashboard(selectedDate);
    } catch (err: any) {
      setWaChatLogs((prev) => [
        ...prev,
        { sender: 'bot', text: `Maaf Kak, sistem sedang bermasalah: ${err.message}`, time: nowTime },
      ]);
    }
  };

  return (
    <div className="min-h-screen bg-background text-on-surface">
      {/* Bilah tipis penanda data sedang dimuat (ganti tanggal / buka tab). */}
      {isLoading && <div className="fixed inset-x-0 top-0 z-50 h-0.5 animate-pulse bg-secondary" />}

      {/* Top Navbar */}
      <header className="sticky top-0 z-40 bg-surface-container-lowest/90 backdrop-blur-md border-b border-outline-variant/20 px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3">
          <Link href="/" className="p-2 bg-surface-container rounded-lg text-secondary hover:bg-surface-container-high transition-colors">
            <span className="material-symbols-outlined">sports_soccer</span>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-bold text-lg text-on-surface tracking-tight">KM7 Core ERP Dashboard</h1>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-primary-container text-on-primary-container uppercase">
                ROLE: ADMIN
              </span>
            </div>
            <p className="text-xs text-on-surface-variant">PT Manasya Anugerah Sejahtera — Serpong Utara</p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="flex w-full items-center gap-1 overflow-x-auto rounded-xl border border-outline-variant/15 bg-surface-container-low p-1 text-sm sm:w-auto">
          <button
            onClick={() => setActiveTab('CALENDAR')}
            className={`shrink-0 px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5 ${
              activeTab === 'CALENDAR' ? 'bg-secondary text-on-secondary shadow-sm' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">calendar_month</span>
            <span>Kalender Lapangan</span>
          </button>
          <button
            onClick={() => setActiveTab('FINANCE')}
            className={`shrink-0 px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5 ${
              activeTab === 'FINANCE' ? 'bg-secondary text-on-secondary shadow-sm' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">query_stats</span>
            <span>Keuangan &amp; Sync</span>
          </button>
          <button
            onClick={() => setActiveTab('HRIS')}
            className={`shrink-0 px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5 ${
              activeTab === 'HRIS' ? 'bg-secondary text-on-secondary shadow-sm' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">badge</span>
            <span>Mini-HRIS</span>
          </button>
          <button
            onClick={() => setActiveTab('WA_SIMULATOR')}
            className={`shrink-0 px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5 ${
              activeTab === 'WA_SIMULATOR' ? 'bg-secondary text-on-secondary shadow-sm' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">smart_toy</span>
            <span>WhatsApp AI Sim</span>
          </button>
          <button
            onClick={() => setActiveTab('AI')}
            className={`shrink-0 px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5 ${
              activeTab === 'AI' ? 'bg-secondary text-on-secondary shadow-sm' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">key</span>
            <span>AI &amp; Kuota</span>
          </button>
          <button
            onClick={() => setActiveTab('REVIEWS')}
            className={`shrink-0 px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5 ${
              activeTab === 'REVIEWS' ? 'bg-secondary text-on-secondary shadow-sm' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">reviews</span>
            <span>Ulasan</span>
          </button>
          <button
            onClick={() => setActiveTab('AUDIT')}
            className={`shrink-0 px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5 ${
              activeTab === 'AUDIT' ? 'bg-secondary text-on-secondary shadow-sm' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">history</span>
            <span>Audit Log</span>
          </button>
        </nav>

        {/* Quick Date Indicator */}
        <div className="flex items-center gap-2">
          {isLoading && (
            <span className="text-[10px] text-secondary font-medium animate-pulse">memuat…</span>
          )}
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="bg-surface-container border border-outline-variant/30 rounded-lg px-3 py-1.5 text-xs text-on-surface focus:outline-none focus:border-secondary"
          />
          <button
            onClick={() => signOut({ callbackUrl: '/login' })}
            title="Keluar"
            className="p-2 rounded-lg bg-surface-container text-on-surface-variant hover:text-error hover:bg-surface-container-high transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">logout</span>
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-[1400px] mx-auto p-4 sm:p-6 space-y-6">
        
        {/* Metric Cards Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Total Revenue */}
          <div className="bg-surface-container-low border border-outline-variant/15 p-5 rounded-2xl relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-secondary uppercase tracking-wider">Total Omzet Hari Ini</span>
              <span className="material-symbols-outlined text-secondary">payments</span>
            </div>
            {isLoading ? (
              <Skeleton className="mt-3 h-7 w-36" />
            ) : (
              <p className="text-2xl font-extrabold text-on-surface mt-2">
                Rp {grandTotalRev.toLocaleString('id-ID')}
              </p>
            )}
            <p className="text-xs text-on-surface-variant mt-1">
              Booking: Rp {totalBookingRev.toLocaleString('id-ID')} | Luar: Rp {parkingRevenue.toLocaleString('id-ID')}
            </p>
          </div>

          {/* Card 2: Parking Revenue (Synced via WhatsApp) */}
          <div className="bg-surface-container-low border border-outline-variant/15 p-5 rounded-2xl relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-tertiary uppercase tracking-wider">Pendapatan Parkir (WA)</span>
              <span className="material-symbols-outlined text-tertiary">local_parking</span>
            </div>
            {isLoading ? (
              <Skeleton className="mt-3 h-7 w-32" />
            ) : (
              <p className="text-2xl font-extrabold text-on-surface mt-2">
                Rp {parkingRevenue.toLocaleString('id-ID')}
              </p>
            )}
            <div className="flex items-center gap-1 text-[11px] text-secondary mt-1">
              <span className="material-symbols-outlined text-[14px]">sync</span>
              <span>
                {n8nActive
                  ? 'Tersinkronisasi ke Google Sheets'
                  : 'Sinkronisasi belum aktif (mode mock)'}
              </span>
            </div>
          </div>

          {/* Card 3: Pitch Occupancy */}
          <div className="bg-surface-container-low border border-outline-variant/15 p-5 rounded-2xl relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-primary uppercase tracking-wider">Okupansi Lapangan</span>
              <span className="material-symbols-outlined text-primary">sports_soccer</span>
            </div>
            {isLoading ? (
              <Skeleton className="mt-3 h-7 w-28" />
            ) : (
              <p className="text-2xl font-extrabold text-on-surface mt-2">{occupancyPct}% Terisi</p>
            )}
            <p className="text-xs text-on-surface-variant mt-1">
              Lapangan A: {bookedA} slot | Lapangan B: {bookedB} slot
            </p>
          </div>

          {/* Card 4: Staf & Shift */}
          <div className="bg-surface-container-low border border-outline-variant/15 p-5 rounded-2xl relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">Staf Aktif</span>
              <span className="material-symbols-outlined text-on-surface-variant">group</span>
            </div>
            {isLoading ? (
              <Skeleton className="mt-3 h-7 w-28" />
            ) : (
              <p className="text-2xl font-extrabold text-on-surface mt-2">
                {activeStaff} / {employees.length} Petugas
              </p>
            )}
            <p className="text-xs text-secondary mt-1 flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">verified</span>
              <span>
                {attendedToday > 0
                  ? `${attendedToday} absensi selfie hari ini`
                  : 'Belum ada absensi hari ini'}
              </span>
            </p>
          </div>
        </div>

        {/* TAB 1: ADVANCED CALENDAR WITH COLOR CODING */}
        {activeTab === 'CALENDAR' && (
          <div className="space-y-4">
            {/* Color Legend Card */}
            <div className="bg-surface-container-low border border-outline-variant/20 p-4 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-1 font-semibold text-on-surface">
                <span className="material-symbols-outlined text-sm">palette</span>
                <span>Panduan Kode Warna Kalender:</span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded bg-white border border-zinc-400"></span>
                  <span>Putih = Tersedia (Available)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded bg-zinc-950 border border-zinc-700"></span>
                  <span>Hitam = Tutup / Maintenance (Manual Block)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded bg-blue-600"></span>
                  <span className="font-semibold text-primary">Biru = Terisi Jam Ganjil (07, 09, 11, 19...)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded bg-rose-600"></span>
                  <span className="font-semibold text-error">Merah = Terisi Jam Genap (08, 10, 12, 20...)</span>
                </div>
              </div>
              <div className="text-[11px] text-on-surface-variant">
                *Klik slot kosong/tutup untuk mengubah status blokir manual.
              </div>
            </div>

            {/* Dual Pitch Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              
              {/* LAPANGAN A */}
              <div className="bg-surface-container-low border border-outline-variant/20 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-outline-variant/15 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-secondary"></span>
                    <h2 className="font-bold text-base text-on-surface">LAPANGAN A (25×15m)</h2>
                  </div>
                  <span className="text-xs px-2.5 py-1 rounded-full bg-surface-container font-mono text-secondary">
                    Rumput Pro · LED 800 Lux
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {slotsFieldA.map((slot) => {
                    const colorData = determineSlotColor(slot.status, slot.hour);
                    return (
                      <button
                        key={slot.hour}
                        onClick={() => handleToggleSlot('A', slot.hour)}
                        className={`p-3 rounded-xl flex flex-col justify-between h-24 text-left transition-transform active:scale-95 ${colorData.bgClass}`}
                        title={slot.status === 'BOOKED' ? `Booked oleh: ${slot.bookedBy}` : 'Klik untuk ubah status'}
                      >
                        <div className="flex items-center justify-between w-full">
                          <span className="font-mono text-xs font-bold">
                            {String(slot.hour).padStart(2, '0')}:00
                          </span>
                          <span className="text-[10px] opacity-80 uppercase font-semibold">
                            {slot.hour % 2 !== 0 ? 'Ganjil' : 'Genap'}
                          </span>
                        </div>
                        <div className="mt-1">
                          <p className="text-[11px] font-bold leading-tight line-clamp-1">
                            {slot.status === 'BOOKED' ? slot.bookedBy : colorData.label}
                          </p>
                          <p className="text-[10px] opacity-75 mt-0.5">
                            {slot.status === 'BOOKED'
                              ? `Rp ${(slot.price || 0).toLocaleString('id-ID')}`
                              : slot.status === 'BLOCKED'
                              ? 'Ditutup'
                              : 'Klik blokir'}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* LAPANGAN B */}
              <div className="bg-surface-container-low border border-outline-variant/20 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-outline-variant/15 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-primary"></span>
                    <h2 className="font-bold text-base text-on-surface">LAPANGAN B (20×13m)</h2>
                  </div>
                  <span className="text-xs px-2.5 py-1 rounded-full bg-surface-container font-mono text-primary">
                    Serbaguna · 5v5 / 6v6
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {slotsFieldB.map((slot) => {
                    const colorData = determineSlotColor(slot.status, slot.hour);
                    return (
                      <button
                        key={slot.hour}
                        onClick={() => handleToggleSlot('B', slot.hour)}
                        className={`p-3 rounded-xl flex flex-col justify-between h-24 text-left transition-transform active:scale-95 ${colorData.bgClass}`}
                        title={slot.status === 'BOOKED' ? `Booked oleh: ${slot.bookedBy}` : 'Klik untuk ubah status'}
                      >
                        <div className="flex items-center justify-between w-full">
                          <span className="font-mono text-xs font-bold">
                            {String(slot.hour).padStart(2, '0')}:00
                          </span>
                          <span className="text-[10px] opacity-80 uppercase font-semibold">
                            {slot.hour % 2 !== 0 ? 'Ganjil' : 'Genap'}
                          </span>
                        </div>
                        <div className="mt-1">
                          <p className="text-[11px] font-bold leading-tight line-clamp-1">
                            {slot.status === 'BOOKED' ? slot.bookedBy : colorData.label}
                          </p>
                          <p className="text-[10px] opacity-75 mt-0.5">
                            {slot.status === 'BOOKED'
                              ? `Rp ${(slot.price || 0).toLocaleString('id-ID')}`
                              : slot.status === 'BLOCKED'
                              ? 'Ditutup'
                              : 'Klik blokir'}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

            </div>

            {/* Daftar booking & aksi admin (konfirmasi manual / cancel / reschedule) */}
            <div className="bg-surface-container-low border border-outline-variant/20 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-on-surface">Booking pada {selectedDate}</h3>
                  <p className="text-[11px] text-on-surface-variant">
                    Konfirmasi pembayaran manual, batalkan, atau pindahkan jadwal. Pembatalan booking lunas
                    otomatis dicatat sebagai refund; pindah jam hanya bila totalnya sama.
                  </p>
                </div>
                <span className="text-[11px] text-on-surface-variant">
                  {adminBookings.length} booking
                </span>
              </div>

              {bookingNotice && (
                <p className="rounded-lg bg-surface-container p-2 text-[11px] text-on-surface-variant">
                  {bookingNotice}
                </p>
              )}

              {adminBookings.length === 0 ? (
                <p className="py-4 text-center text-xs text-on-surface-variant">
                  Belum ada booking pada tanggal ini.
                </p>
              ) : (
                <div className="space-y-2">
                  {adminBookings.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-lg border border-outline-variant/20 bg-surface-container/40 p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] font-bold text-on-surface">
                              {b.bookingCode}
                            </span>
                            <span className="rounded bg-surface-container px-1.5 py-0.5 text-[10px] font-bold text-on-surface-variant">
                              {b.fieldName}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                b.status === 'PAID'
                                  ? 'bg-secondary-container text-on-secondary-container'
                                  : b.status === 'PENDING'
                                    ? 'bg-tertiary-container text-on-tertiary-container'
                                    : 'bg-error-container text-on-error-container'
                              }`}
                            >
                              {b.status}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-on-surface-variant">
                            {String(b.startHour).padStart(2, '0')}:00–
                            {String(b.endHour).padStart(2, '0')}:00 · {b.customerName} ·{' '}
                            {b.customerPhone} · Rp {b.totalAmount.toLocaleString('id-ID')}
                          </p>
                          {b.paymentStatus === 'PAID' && (
                            <p className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-on-surface-variant">
                              <span>
                                Lunas via {b.paymentMethod ?? '-'}
                                {b.confirmedBy ? ` · dikonfirmasi ${b.confirmedBy}` : ''}
                              </span>
                              {b.proofUrl && (
                                <a
                                  href={b.proofUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="font-bold text-secondary underline"
                                >
                                  Lihat bukti
                                </a>
                              )}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          {b.status === 'PENDING' && (
                            <button
                              onClick={() => {
                                setPaymentConfirmId(paymentConfirmId === b.id ? null : b.id);
                                setManualPayment({ method: 'TRANSFER', note: '', proof: null });
                              }}
                              className="rounded-lg bg-secondary px-2.5 py-1.5 text-[11px] font-bold text-on-secondary"
                            >
                              Tandai Lunas
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setRescheduleId(rescheduleId === b.id ? null : b.id);
                              setRescheduleForm({
                                date: b.date,
                                startHour: b.startHour,
                                endHour: b.endHour,
                              });
                            }}
                            className="rounded-lg bg-surface-container px-2.5 py-1.5 text-[11px] font-bold text-on-surface hover:bg-surface-container-high"
                          >
                            Pindah Jam
                          </button>
                          <button
                            onClick={() => handleCancelBooking(b)}
                            className="rounded-lg bg-error-container px-2.5 py-1.5 text-[11px] font-bold text-on-error-container"
                          >
                            Batalkan
                          </button>
                        </div>
                      </div>

                      {paymentConfirmId === b.id && (
                        <form
                          onSubmit={(e) => handleConfirmManualPayment(e, b)}
                          className="mt-3 grid grid-cols-1 gap-2 border-t border-outline-variant/20 pt-3 sm:grid-cols-4"
                        >
                          <label className="text-[10px] font-semibold text-on-surface-variant">
                            Metode
                            <select
                              value={manualPayment.method}
                              onChange={(e) => setManualPayment((p) => ({ ...p, method: e.target.value }))}
                              className="mt-0.5 block w-full rounded-lg border border-outline-variant/30 bg-surface-container px-2 py-1.5 text-xs text-on-surface"
                            >
                              <option value="TRANSFER">Transfer Bank</option>
                              <option value="TUNAI">Tunai</option>
                              <option value="QRIS_MANUAL">QRIS Manual</option>
                              <option value="LAINNYA">Lainnya</option>
                            </select>
                          </label>
                          <label className="text-[10px] font-semibold text-on-surface-variant">
                            Bukti transfer (opsional)
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              onChange={(e) =>
                                setManualPayment((p) => ({ ...p, proof: e.target.files?.[0] ?? null }))
                              }
                              className="mt-0.5 block w-full text-[10px] text-on-surface-variant"
                            />
                          </label>
                          <label className="text-[10px] font-semibold text-on-surface-variant sm:col-span-2">
                            Catatan verifikasi (opsional)
                            <input
                              value={manualPayment.note}
                              onChange={(e) => setManualPayment((p) => ({ ...p, note: e.target.value }))}
                              placeholder="Contoh: Transfer sudah cocok mutasi"
                              className="mt-0.5 block w-full rounded-lg border border-outline-variant/30 bg-surface-container px-2 py-1.5 text-xs text-on-surface"
                            />
                          </label>
                          <div className="sm:col-span-4 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="text-on-surface-variant">
                              Konfirmasi Rp {b.totalAmount.toLocaleString('id-ID')} untuk {b.bookingCode}. Aksi ini membuat ledger pendapatan.
                            </span>
                            <span className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => setPaymentConfirmId(null)}
                                className="rounded-lg bg-surface-container px-3 py-1.5 font-bold text-on-surface"
                              >
                                Batal
                              </button>
                              <button type="submit" className="rounded-lg bg-secondary px-3 py-1.5 font-bold text-on-secondary">
                                Konfirmasi Lunas
                              </button>
                            </span>
                          </div>
                        </form>
                      )}

                      {rescheduleId === b.id && (
                        <form
                          onSubmit={(e) => handleRescheduleBooking(e, b)}
                          className="mt-3 flex flex-wrap items-end gap-2 border-t border-outline-variant/20 pt-3"
                        >
                          <label className="text-[10px] font-semibold text-on-surface-variant">
                            Tanggal
                            <input
                              type="date"
                              value={rescheduleForm.date}
                              onChange={(e) =>
                                setRescheduleForm((p) => ({ ...p, date: e.target.value }))
                              }
                              className="mt-0.5 block rounded-lg border border-outline-variant/30 bg-surface-container px-2 py-1.5 text-xs text-on-surface"
                            />
                          </label>
                          <label className="text-[10px] font-semibold text-on-surface-variant">
                            Mulai
                            <select
                              value={rescheduleForm.startHour}
                              onChange={(e) =>
                                setRescheduleForm((p) => ({
                                  ...p,
                                  startHour: Number(e.target.value),
                                }))
                              }
                              className="mt-0.5 block rounded-lg border border-outline-variant/30 bg-surface-container px-2 py-1.5 text-xs text-on-surface"
                            >
                              {Array.from({ length: 17 }, (_, i) => i + 6).map((h) => (
                                <option key={h} value={h}>
                                  {String(h).padStart(2, '0')}:00
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="text-[10px] font-semibold text-on-surface-variant">
                            Selesai
                            <select
                              value={rescheduleForm.endHour}
                              onChange={(e) =>
                                setRescheduleForm((p) => ({ ...p, endHour: Number(e.target.value) }))
                              }
                              className="mt-0.5 block rounded-lg border border-outline-variant/30 bg-surface-container px-2 py-1.5 text-xs text-on-surface"
                            >
                              {Array.from({ length: 18 }, (_, i) => i + 7).map((h) => (
                                <option key={h} value={h}>
                                  {String(h).padStart(2, '0')}:00
                                </option>
                              ))}
                            </select>
                          </label>
                          <button
                            type="submit"
                            className="rounded-lg bg-secondary px-3 py-2 text-[11px] font-bold text-on-secondary"
                          >
                            Simpan Jadwal
                          </button>
                        </form>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: FINANCIAL ANALYTICS & GOOGLE SHEETS RECONCILIATION */}
        {activeTab === 'FINANCE' && (
          <div className="bg-surface-container-low border border-outline-variant/20 rounded-2xl p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-bold text-lg text-on-surface">Rekap Transaksi &amp; Sinkronisasi Keuangan</h2>
                <p className="text-xs text-on-surface-variant">
                  Setiap transaksi booking lunas &amp; laporan parkir otomatis dialirkan ke master Google Sheets melalui webhook n8n.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => handleToggleService('sheets')}
                  disabled={serviceBusy !== null}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors disabled:opacity-50 ${
                    serviceSettings?.sheetsSyncEnabled
                      ? 'bg-secondary text-on-secondary'
                      : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                  }`}
                  title="Aktifkan hanya setelah Admin login"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    {serviceSettings?.sheetsSyncEnabled ? 'toggle_on' : 'toggle_off'}
                  </span>
                  <span>
                    {serviceBusy === 'sheets'
                      ? 'Menyimpan...'
                      : serviceSettings?.sheetsSyncEnabled
                        ? 'Sheets Aktif'
                        : 'Sheets Nonaktif'}
                  </span>
                </button>
                <div
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container text-xs font-medium ${
                    n8nActive ? 'text-secondary' : 'text-on-surface-variant'
                  }`}
                  title={syncInfo?.logs[0]?.message ?? ''}
                >
                  <span className="material-symbols-outlined text-[16px]">
                    {n8nActive ? 'cloud_done' : 'cloud_off'}
                  </span>
                  <span>
                    {!syncInfo
                      ? 'Memeriksa sinkronisasi...'
                      : n8nActive
                        ? `Sinkron Sheets aktif · ${syncInfo.stats.total - syncInfo.stats.failed}/${syncInfo.stats.total} sukses`
                        : syncInfo.configured.sheets
                          ? 'Sinkron Sheets dinonaktifkan Admin'
                          : 'Webhook Google Sheets belum dikonfigurasi'}
                  </span>
                </div>
                <button
                  onClick={handleTestWebhook}
                  disabled={syncTesting}
                  className="px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-xs font-bold text-on-surface flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[16px]">bolt</span>
                  <span>{syncTesting ? 'Menguji...' : 'Uji Webhook'}</span>
                </button>
                <button
                  onClick={handleSyncSheets}
                  disabled={syncBusy || !serviceSettings?.sheetsSyncEnabled}
                  className="px-3 py-1.5 rounded-lg bg-tertiary-container hover:bg-tertiary text-on-tertiary-container hover:text-on-tertiary text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                  title={
                    serviceSettings?.sheetsSyncEnabled
                      ? 'Kirim transaksi yang belum tersinkron ke Google Sheets via n8n'
                      : 'Aktifkan sakelar Sheets terlebih dahulu'
                  }
                >
                  <span className="material-symbols-outlined text-[16px]">sync</span>
                  <span>
                    {syncBusy
                      ? 'Menyinkronkan...'
                      : `Sinkron Sheets${
                          syncInfo?.pending
                            ? ` (${syncInfo.pending.revenue + syncInfo.pending.expense})`
                            : ''
                        }`}
                  </span>
                </button>
                <div className="flex items-center gap-1.5 p-1 rounded-xl bg-surface-container">
                  {([
                    { key: 'csv', label: 'CSV' },
                    { key: 'xlsx', label: 'Excel' },
                    { key: 'pdf', label: 'PDF' },
                  ] as const).map((f) => (
                    <button
                      key={f.key}
                      onClick={() => handleExportFinance(f.key)}
                      className="px-3 py-1.5 bg-tertiary-container hover:bg-tertiary text-on-tertiary-container hover:text-on-tertiary text-xs font-bold rounded-lg flex items-center gap-1.5 transition-all"
                    >
                      <span className="material-symbols-outlined text-[16px]">download</span>
                      <span>{f.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Ringkasan arus kas (ledger) */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-on-surface">Ringkasan Arus Kas</h3>
              <div className="flex items-center gap-1 rounded-xl bg-surface-container p-1">
                {([
                  { key: 'DAILY', label: 'Harian' },
                  { key: 'WEEKLY', label: '7 Hari' },
                  { key: 'MONTHLY', label: 'Bulan Ini' },
                ] as const).map((p) => (
                  <button
                    key={p.key}
                    onClick={() => setSummaryPeriod(p.key)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                      summaryPeriod === p.key
                        ? 'bg-secondary text-on-secondary shadow-sm'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-outline-variant/20 bg-surface-container/60 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                  Uang Masuk
                </p>
                <p className="mt-1 text-xl font-bold text-secondary">
                  Rp {grandTotalRev.toLocaleString('id-ID')}
                </p>
                <p className="mt-1 text-[11px] text-on-surface-variant">
                  Booking lunas Rp {totalBookingRev.toLocaleString('id-ID')} · Luar{' '}
                  {parkingRevenue.toLocaleString('id-ID')}
                </p>
              </div>
              <div className="rounded-xl border border-outline-variant/20 bg-surface-container/60 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                  Pengeluaran
                </p>
                <p className="mt-1 text-xl font-bold text-error">
                  Rp {totalExpense.toLocaleString('id-ID')}
                </p>
                <p className="mt-1 text-[11px] text-on-surface-variant">
                  {expenses.length} catatan pada tanggal ini
                </p>
              </div>
              <div className="rounded-xl border border-outline-variant/20 bg-surface-container/60 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                  Saldo Bersih
                </p>
                <p
                  className={`mt-1 text-xl font-bold ${
                    netBalance >= 0 ? 'text-secondary' : 'text-error'
                  }`}
                >
                  Rp {netBalance.toLocaleString('id-ID')}
                </p>
                <p className="mt-1 text-[11px] text-on-surface-variant">
                  {financeSummary?.bookingCount ?? 0} booking lunas
                </p>
              </div>
            </div>

            {/* Form pengeluaran */}
            <form
              onSubmit={handleAddExpense}
              className="rounded-xl border border-outline-variant/20 p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-on-surface">Catat Pengeluaran</h3>
                {expenseMessage && (
                  <span className="text-[11px] text-on-surface-variant">{expenseMessage}</span>
                )}
              </div>

              <div className="grid gap-2 sm:grid-cols-4">
                <select
                  value={newExpense.kategori}
                  onChange={(e) => setNewExpense((p) => ({ ...p, kategori: e.target.value }))}
                  className="rounded-lg border border-outline-variant/30 bg-surface-container px-3 py-2 text-xs text-on-surface"
                >
                  {['OPERASIONAL', 'GAJI', 'LISTRIK', 'PERAWATAN', 'LAINNYA'].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  value={newExpense.deskripsi}
                  onChange={(e) => setNewExpense((p) => ({ ...p, deskripsi: e.target.value }))}
                  placeholder="Deskripsi (mis. beli bola latihan)"
                  className="rounded-lg border border-outline-variant/30 bg-surface-container px-3 py-2 text-xs text-on-surface sm:col-span-2"
                />
                <input
                  value={newExpense.nominal}
                  onChange={(e) =>
                    setNewExpense((p) => ({ ...p, nominal: e.target.value.replace(/[^\d]/g, '') }))
                  }
                  inputMode="numeric"
                  placeholder="Nominal (Rp)"
                  className="rounded-lg border border-outline-variant/30 bg-surface-container px-3 py-2 text-xs text-on-surface"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={newExpense.metode}
                  onChange={(e) => setNewExpense((p) => ({ ...p, metode: e.target.value }))}
                  className="rounded-lg border border-outline-variant/30 bg-surface-container px-3 py-2 text-xs text-on-surface"
                >
                  {['TUNAI', 'TRANSFER', 'QRIS'].map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <label className="flex cursor-pointer items-center gap-1 rounded-lg border border-dashed border-outline-variant/40 px-2.5 py-2 text-[11px] text-on-surface-variant hover:border-secondary">
                  <span className="material-symbols-outlined text-[15px]">attach_file</span>
                  <span className="max-w-[160px] truncate">
                    {expenseProof ? expenseProof.name : 'Bukti (opsional)'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setExpenseProof(e.target.files?.[0] ?? null)}
                    className="hidden"
                  />
                </label>
                <span className="text-[11px] text-on-surface-variant">
                  Tanggal: {selectedDate}
                </span>
                <button
                  type="submit"
                  className="ml-auto rounded-lg bg-secondary px-4 py-2 text-xs font-bold text-on-secondary transition-opacity hover:opacity-90"
                >
                  Simpan Pengeluaran
                </button>
              </div>
            </form>

            {/* Tabel pengeluaran */}
            <div className="overflow-x-auto rounded-xl border border-outline-variant/20">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-container text-on-surface-variant uppercase text-[11px] font-semibold border-b border-outline-variant/20">
                  <tr>
                    <th className="px-4 py-3">Tanggal</th>
                    <th className="px-4 py-3">Kategori</th>
                    <th className="px-4 py-3">Deskripsi</th>
                    <th className="px-4 py-3">Metode</th>
                    <th className="px-4 py-3">Nominal</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/15 font-mono">
                  {expenses.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center font-sans text-on-surface-variant">
                        Belum ada pengeluaran pada tanggal ini.
                      </td>
                    </tr>
                  ) : (
                    expenses.map((ex) => (
                      <tr key={ex.id} className="hover:bg-surface-container/40 transition-colors">
                        <td className="px-4 py-3 text-on-surface">{ex.tanggal}</td>
                        <td className="px-4 py-3">
                          <span className="rounded bg-error-container px-2 py-0.5 text-[10px] font-bold text-on-error-container">
                            {ex.kategori}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-sans text-on-surface font-medium">
                          {ex.deskripsi}
                        </td>
                        <td className="px-4 py-3 text-on-surface-variant">{ex.metode}</td>
                        <td className="px-4 py-3 font-bold text-error">
                          − Rp {ex.nominal.toLocaleString('id-ID')}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {ex.bukti && (
                            <a
                              href={ex.bukti}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mr-1 inline-block rounded p-1 text-on-surface-variant hover:text-secondary"
                              title="Lihat bukti"
                            >
                              <span className="material-symbols-outlined text-[16px]">
                                receipt_long
                              </span>
                            </a>
                          )}
                          <button
                            onClick={() => handleDeleteExpense(ex.id)}
                            className="rounded p-1 text-on-surface-variant hover:text-error"
                            title="Hapus pengeluaran"
                          >
                            <span className="material-symbols-outlined text-[16px]">delete</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Transactions Table */}
            <div className="overflow-x-auto rounded-xl border border-outline-variant/20">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-container text-on-surface-variant uppercase text-[11px] font-semibold border-b border-outline-variant/20">
                  <tr>
                    <th className="px-4 py-3">Tanggal</th>
                    <th className="px-4 py-3">Kategori</th>
                    <th className="px-4 py-3">Deskripsi Transaksi</th>
                    <th className="px-4 py-3">Sumber</th>
                    <th className="px-4 py-3">Metode</th>
                    <th className="px-4 py-3">Nominal</th>
                    <th className="px-4 py-3">Sinkronisasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/15 font-mono">
                  {recentTransactions.map((tx, idx) => (
                    <tr key={idx} className="hover:bg-surface-container/40 transition-colors">
                      <td className="px-4 py-3 text-on-surface">{tx.Tanggal}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            tx.Kategori === 'BOOKING_LAPANGAN'
                              ? 'bg-primary-container text-on-primary-container'
                              : 'bg-tertiary-container text-on-tertiary-container'
                          }`}
                        >
                          {tx.Kategori}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-sans text-on-surface font-medium">{tx.Deskripsi}</td>
                      <td className="px-4 py-3 text-on-surface-variant">{tx.Sumber}</td>
                      <td className="px-4 py-3 text-on-surface-variant">{tx.Metode}</td>
                      <td className="px-4 py-3 font-bold text-secondary">
                        Rp {tx.Nominal.toLocaleString('id-ID')}
                      </td>
                      <td className="px-4 py-3 font-sans">
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                            n8nActive ? 'text-secondary' : 'text-on-surface-variant'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[14px]">
                            {n8nActive ? 'cloud_done' : 'storage'}
                          </span>
                          <span>{n8nActive ? 'Terkirim ke n8n' : 'Lokal (DB)'}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Panel sinkronisasi n8n */}
            <div className="rounded-xl border border-outline-variant/20 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-bold text-sm text-on-surface">Riwayat Sinkronisasi n8n</h3>
                <button
                  onClick={loadSync}
                  className="text-xs text-secondary font-semibold hover:underline flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[14px]">refresh</span>
                  <span>Muat ulang</span>
                </button>
              </div>

              {syncNotice && (
                <p className="text-xs text-on-surface-variant bg-surface-container rounded-lg p-2.5">
                  {syncNotice}
                </p>
              )}

              {serviceNotice && (
                <p className="text-xs text-on-surface-variant bg-surface-container rounded-lg p-2.5">
                  {serviceNotice}
                </p>
              )}

              {!syncInfo || syncInfo.logs.length === 0 ? (
                <p className="text-xs text-on-surface-variant">
                  Belum ada riwayat sinkronisasi. Klik <strong>Uji Webhook</strong> untuk mencoba.
                </p>
              ) : (
                <ul className="space-y-2">
                  {syncInfo.logs.map((l) => (
                    <li
                      key={l.id}
                      className="flex items-start justify-between gap-3 text-xs bg-surface-container/60 rounded-lg p-2.5"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span
                            className={`material-symbols-outlined text-[15px] ${
                              l.ok ? 'text-secondary' : 'text-error'
                            }`}
                          >
                            {l.ok ? 'check_circle' : 'error'}
                          </span>
                          <span className="font-bold text-on-surface">{l.event}</span>
                          {l.targetHost && (
                            <span className="text-on-surface-variant font-mono">→ {l.targetHost}</span>
                          )}
                        </div>
                        <p className="text-on-surface-variant">{l.message}</p>
                      </div>
                      <div className="text-right text-[11px] text-on-surface-variant whitespace-nowrap">
                        <div>{fmtWibTime(l.createdAt)} WIB</div>
                        <div>{l.attempts}x · {l.durationMs ?? 0} ms</div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Hari libur → tarif WEEKEND_HOLIDAY */}
            <div className="space-y-3 border-t border-outline-variant/20 pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-on-surface">Hari Libur</h3>
                  <p className="text-[11px] text-on-surface-variant">
                    Tanggal libur otomatis memakai tarif WEEKEND_HOLIDAY di web, ERP, dan WhatsApp.
                  </p>
                </div>
                <span className="text-[11px] text-on-surface-variant">
                  {holidays.length} tanggal
                </span>
              </div>

              {holidays.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {holidays.map((h) => (
                    <span
                      key={h.id}
                      className="flex items-center gap-1.5 rounded-full bg-surface-container px-2.5 py-1 text-[11px] text-on-surface"
                    >
                      <strong className="font-mono">{h.date}</strong>
                      <span>{h.name}</span>
                      <button
                        onClick={() => handleDeleteHoliday(h.id)}
                        className="text-on-surface-variant hover:text-error"
                        title="Hapus"
                      >
                        <span className="material-symbols-outlined text-[14px]">close</span>
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <form onSubmit={handleAddHoliday} className="flex flex-wrap items-end gap-2">
                <input
                  type="date"
                  required
                  value={newHoliday.date}
                  onChange={(e) => setNewHoliday((p) => ({ ...p, date: e.target.value }))}
                  className="rounded-lg border border-outline-variant/30 bg-surface-container px-3 py-2 text-xs text-on-surface"
                />
                <input
                  type="text"
                  required
                  minLength={3}
                  placeholder="Nama hari libur (mis. Idul Fitri)"
                  value={newHoliday.name}
                  onChange={(e) => setNewHoliday((p) => ({ ...p, name: e.target.value }))}
                  className="min-w-[200px] flex-1 rounded-lg border border-outline-variant/30 bg-surface-container px-3 py-2 text-xs text-on-surface"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-secondary px-3 py-2 text-xs font-bold text-on-secondary"
                >
                  Tambah
                </button>
              </form>

              {holidayNotice && (
                <p className="text-[11px] text-on-surface-variant">{holidayNotice}</p>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: MINI-HRIS & ATTENDANCE */}
        {activeTab === 'HRIS' && (
          <div className="bg-surface-container-low border border-outline-variant/20 rounded-2xl p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-bold text-lg text-on-surface">Mini-HRIS: Jadwal Shift &amp; Log Kehadiran Karyawan</h2>
                <p className="text-xs text-on-surface-variant">
                  Presensi berbasis foto selfie dengan verifikasi timestamp server (anti-backdating).
                </p>
              </div>
              <span className="text-xs px-3 py-1.5 rounded-lg bg-surface-container text-on-surface-variant">
                {employees.length} karyawan
              </span>
            </div>

            {/* Export rekap absensi */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-on-surface-variant">Export absensi {selectedDate}:</span>
              {([
                { key: 'xlsx', label: 'Excel' },
                { key: 'pdf', label: 'PDF' },
              ] as const).map((f) => (
                <button
                  key={f.key}
                  onClick={() => handleExportAttendance(f.key)}
                  className="px-3 py-1.5 bg-tertiary-container hover:bg-tertiary text-on-tertiary-container hover:text-on-tertiary text-xs font-bold rounded-lg flex items-center gap-1.5 transition-all"
                >
                  <span className="material-symbols-outlined text-[16px]">download</span>
                  <span>{f.label}</span>
                </button>
              ))}
            </div>

            {/* Form tambah karyawan */}
            <form
              onSubmit={handleAddEmployee}
              className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-surface-container border border-outline-variant/20"
            >
              <input
                value={newEmp.nama}
                onChange={(e) => setNewEmp({ ...newEmp, nama: e.target.value })}
                placeholder="Nama karyawan"
                className="bg-surface-container-low border border-outline-variant/30 rounded-lg px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary"
              />
              <input
                value={newEmp.phone}
                onChange={(e) => setNewEmp({ ...newEmp, phone: e.target.value })}
                placeholder="No. WhatsApp (62812…)"
                className="bg-surface-container-low border border-outline-variant/30 rounded-lg px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary"
              />
              <input
                value={newEmp.posisi}
                onChange={(e) => setNewEmp({ ...newEmp, posisi: e.target.value })}
                placeholder="Posisi"
                className="bg-surface-container-low border border-outline-variant/30 rounded-lg px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary"
              />
              <button
                type="submit"
                className="rounded-lg bg-secondary text-on-secondary text-xs font-bold hover:opacity-90 transition-opacity py-2"
              >
                + Tambah Karyawan
              </button>
            </form>
            {empMessage && <p className="text-xs text-secondary">{empMessage}</p>}

            {/* Kartu karyawan dinamis */}
            {employees.length === 0 ? (
              <p className="text-xs text-on-surface-variant">Belum ada karyawan.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {employees.map((emp) => {
                  const att = attendanceByEmployee.get(emp.id);
                  const initials = emp.nama
                    .split(' ')
                    .map((w) => w[0])
                    .slice(0, 2)
                    .join('')
                    .toUpperCase();
                  return (
                    <div
                      key={emp.id}
                      className="p-4 rounded-xl bg-surface-container border border-outline-variant/20 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center font-bold flex-shrink-0">
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-bold text-sm text-on-surface truncate">{emp.nama}</h3>
                            <p className="text-xs text-on-surface-variant truncate">{emp.posisi}</p>
                          </div>
                        </div>
                        <button
                          onClick={() => handleToggleEmployee(emp)}
                          title={emp.status === 'ACTIVE' ? 'Nonaktifkan' : 'Aktifkan'}
                          className={`text-[10px] font-bold px-2 py-1 rounded-full flex-shrink-0 ${
                            emp.status === 'ACTIVE'
                              ? 'bg-secondary-container text-on-secondary-container'
                              : 'bg-surface-container-high text-on-surface-variant'
                          }`}
                        >
                          {emp.status}
                        </button>
                      </div>

                      {/* Penjadwalan shift (PRD G-4) */}
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-on-surface-variant">Shift {selectedDate}:</span>
                        <span className="flex items-center gap-2">
                          <button
                            onClick={() =>
                              setShiftEditor({
                                employeeId: emp.id,
                                date: selectedDate,
                                startTime: '08:00',
                                endTime: '16:00',
                                notes: '',
                              })
                            }
                            className="font-bold text-primary hover:underline"
                          >
                            Atur Shift
                          </button>
                          {emp.shift && (
                            <button
                              onClick={() => handleDeleteShift(emp.id)}
                              className="font-bold text-error hover:underline"
                            >
                              Hapus
                            </button>
                          )}
                        </span>
                      </div>

                      {shiftEditor?.employeeId === emp.id && (
                        <form
                          onSubmit={handleSaveShift}
                          className="space-y-2 rounded-lg bg-surface-container-high/50 p-3"
                        >
                          <input
                            type="date"
                            value={shiftEditor.date}
                            onChange={(e) => setShiftEditor({ ...shiftEditor, date: e.target.value })}
                            className="w-full bg-surface-container-low border border-outline-variant/30 rounded-lg px-2 py-1.5 text-xs text-on-surface"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="time"
                              value={shiftEditor.startTime}
                              onChange={(e) =>
                                setShiftEditor({ ...shiftEditor, startTime: e.target.value })
                              }
                              className="bg-surface-container-low border border-outline-variant/30 rounded-lg px-2 py-1.5 text-xs text-on-surface"
                            />
                            <input
                              type="time"
                              value={shiftEditor.endTime}
                              onChange={(e) =>
                                setShiftEditor({ ...shiftEditor, endTime: e.target.value })
                              }
                              className="bg-surface-container-low border border-outline-variant/30 rounded-lg px-2 py-1.5 text-xs text-on-surface"
                            />
                          </div>
                          <input
                            value={shiftEditor.notes}
                            onChange={(e) => setShiftEditor({ ...shiftEditor, notes: e.target.value })}
                            placeholder="Catatan (opsional)"
                            className="w-full bg-surface-container-low border border-outline-variant/30 rounded-lg px-2 py-1.5 text-xs text-on-surface"
                          />
                          <div className="flex gap-2">
                            <button
                              type="submit"
                              className="flex-1 rounded-lg bg-secondary text-on-secondary text-xs font-bold py-1.5 hover:opacity-90"
                            >
                              Simpan
                            </button>
                            <button
                              type="button"
                              onClick={() => setShiftEditor(null)}
                              className="flex-1 rounded-lg bg-surface-container text-on-surface text-xs font-bold py-1.5 hover:bg-surface-container-high"
                            >
                              Batal
                            </button>
                          </div>
                        </form>
                      )}

                      <div className="border-t border-outline-variant/15 pt-2 text-xs space-y-1">
                        <div className="flex justify-between">
                          <span className="text-on-surface-variant">Shift Hari Ini:</span>
                          <span className="font-semibold text-secondary">{emp.shift || '—'}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-on-surface-variant">Clock-In:</span>
                          <span className="font-mono text-on-surface flex items-center gap-2">
                            {att ? fmtWibTime(att.clockInAt) : 'Belum absen'}
                            {att?.photoUrl && (
                              <a href={att.photoUrl} target="_blank" rel="noreferrer" title="Lihat foto selfie">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={att.photoUrl}
                                  alt="Selfie absensi"
                                  className="w-7 h-7 rounded object-cover border border-outline-variant/30"
                                />
                              </a>
                            )}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-on-surface-variant">Clock-Out:</span>
                          <span className="font-mono text-on-surface">
                            {att?.clockOutAt ? fmtWibTime(att.clockOutAt) : '—'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-on-surface-variant">Status:</span>
                          <span className={`font-bold ${att?.status === 'LATE' ? 'text-tertiary' : 'text-secondary'}`}>
                            {att ? (att.status === 'LATE' ? 'Terlambat' : 'Tepat Waktu') : 'Belum Hadir'}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: WHATSAPP AI AGENT SIMULATOR */}
        {activeTab === 'WA_SIMULATOR' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-1 bg-surface-container-low border border-outline-variant/20 rounded-2xl p-5 space-y-4">
              <h2 className="font-bold text-base text-on-surface">Uji Coba WA Agent (Database Asli)</h2>
              <p className="text-xs text-on-surface-variant leading-relaxed">
                Pesan diproses oleh WA Agent dan tool database asli; balasan simulator tidak dikirim ke WhatsApp.
                Ketik pesan seolah-olah Anda adalah:
                <br /><strong className="text-on-surface">1. Pelanggan:</strong> Bertanya slot kosong atau minta booking.
                <br /><strong className="text-on-surface">2. Petugas Parkir:</strong> Kirim setoran parkir offline (misal: <em>"Parkir Pagi: 150000"</em> atau <em>"Parkir sore 200rb"</em>).
              </p>

              <div className="space-y-2 pt-2">
                <span className="text-xs font-semibold text-secondary uppercase">Quick Prompt Contoh:</span>
                <div className="flex flex-col gap-1.5">
                  <button
                    onClick={() => setWaChatInput('Parkir Pagi: 150000')}
                    className="text-left text-xs p-2 rounded-lg bg-surface-container hover:bg-surface-container-high transition-colors"
                  >
                    🚗 &quot;Parkir Pagi: 150000&quot;
                  </button>
                  <button
                    onClick={() => setWaChatInput('Halo min, Lapangan A malam ini ada yang kosong?')}
                    className="text-left text-xs p-2 rounded-lg bg-surface-container hover:bg-surface-container-high transition-colors"
                  >
                    ⚽ &quot;Halo min, Lapangan A malam ini ada yang kosong?&quot;
                  </button>
                  <button
                    onClick={() => setWaChatInput('Parkir Sore 220rb')}
                    className="text-left text-xs p-2 rounded-lg bg-surface-container hover:bg-surface-container-high transition-colors"
                  >
                    🚗 &quot;Parkir Sore 220rb&quot;
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-outline-variant/15 space-y-2">
                <span className="text-xs font-semibold text-secondary uppercase">Status Pengirim WhatsApp</span>
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      waStatus?.connected ? 'bg-secondary' : 'bg-tertiary'
                    }`}
                  />
                  <span className="text-xs font-bold uppercase text-on-surface">
                    {waStatus?.provider ?? '—'}
                  </span>
                </div>
                <p className="text-[11px] text-on-surface-variant leading-relaxed">
                  {waStatus?.message ?? 'Memeriksa status...'}
                </p>

                <button
                  onClick={() => handleToggleService('wa')}
                  disabled={serviceBusy !== null}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-[11px] font-bold transition-colors disabled:opacity-50 ${
                    serviceSettings?.waBotEnabled
                      ? 'bg-secondary text-on-secondary'
                      : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px]">
                      {serviceSettings?.waBotEnabled ? 'toggle_on' : 'toggle_off'}
                    </span>
                    Auto-Reply WA
                  </span>
                  <span>
                    {serviceBusy === 'wa'
                      ? 'Menyimpan...'
                      : serviceSettings?.waBotEnabled
                        ? 'AKTIF'
                        : 'NONAKTIF'}
                  </span>
                </button>
                <p className="text-[10px] text-on-surface-variant leading-relaxed">
                  Bot hanya membalas jika sakelar aktif DAN gateway WhatsApp sudah terhubung.
                </p>
                {serviceNotice && (
                  <p className="text-[10px] text-on-surface-variant bg-surface-container rounded-lg p-2">
                    {serviceNotice}
                  </p>
                )}

                {!waStatus?.connected && (
                  <div className="space-y-2">
                    <p className="text-[11px] text-tertiary">
                      Gateway belum terhubung. QR hanya dapat dilihat oleh Admin yang sudah login.
                    </p>
                    <button
                      onClick={() => {
                        if (showGatewayQr) {
                          setShowGatewayQr(false);
                          return;
                        }
                        void handleRefreshQr();
                      }}
                      disabled={qrBusy}
                      className="rounded-lg bg-secondary px-3 py-1.5 text-[11px] font-bold text-on-secondary disabled:opacity-50"
                    >
                      {qrBusy
                        ? 'Membuat QR...'
                        : showGatewayQr
                          ? 'Sembunyikan QR'
                          : 'Tampilkan QR Aman'}
                    </button>
                    {showGatewayQr && (
                      <div className="space-y-2">
                        <div className="rounded-xl bg-white p-2">
                          <img
                            src={`/api/v1/admin/wa-gateway/qr?at=${qrNonce}`}
                            alt="QR pairing WhatsApp Baileys"
                            className="mx-auto h-52 w-52"
                          />
                        </div>
                        <button
                          onClick={handleRefreshQr}
                          disabled={qrBusy}
                          className="w-full rounded-lg bg-surface-container px-3 py-1.5 text-[11px] font-bold text-on-surface-variant hover:bg-surface-container-high disabled:opacity-50"
                        >
                          {qrBusy ? 'Membuat QR...' : 'Muat Ulang QR'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Chat Device Simulator */}
            <div className="lg:col-span-2 bg-surface-container-lowest border border-outline-variant/20 rounded-2xl overflow-hidden flex flex-col h-[520px]">
              {/* WhatsApp Header */}
              <div className="bg-surface-container p-3.5 border-b border-outline-variant/20 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center font-bold text-xs">
                    KM7
                  </div>
                  <div>
                    <h3 className="font-bold text-xs text-on-surface">KM7 Arena AI Agent</h3>
                    <p className="text-[10px] text-secondary flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-secondary animate-pulse"></span>
                      Online · Agent &amp; Database KM7
                    </p>
                  </div>
                </div>
                <span className="material-symbols-outlined text-on-surface-variant text-[20px]">more_vert</span>
              </div>

              {/* Chat Body */}
              <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-[#070e24]">
                {waChatLogs.map((log, index) => (
                  <div
                    key={index}
                    className={`flex flex-col max-w-[80%] rounded-2xl p-3 text-xs leading-relaxed ${
                      log.sender === 'user'
                        ? 'ml-auto bg-primary-container text-on-primary-container rounded-br-xs'
                        : 'mr-auto bg-surface-container text-on-surface rounded-bl-xs border border-outline-variant/20'
                    }`}
                  >
                    <p className="whitespace-pre-line">{log.text}</p>
                    <span className="text-[9px] opacity-70 mt-1 self-end font-mono">{log.time}</span>
                  </div>
                ))}
              </div>

              {/* Chat Input */}
              <div className="p-3 bg-surface-container border-t border-outline-variant/20 flex items-center gap-2">
                <input
                  type="text"
                  value={waChatInput}
                  onChange={(e) => setWaChatInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSendWaSim()}
                  placeholder="Ketik pesan WhatsApp..."
                  className="flex-1 bg-surface-container-low border border-outline-variant/30 rounded-xl px-3.5 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary"
                />
                <button
                  onClick={handleSendWaSim}
                  className="p-2 rounded-xl bg-secondary text-on-secondary hover:bg-secondary-fixed transition-colors flex items-center justify-center"
                >
                  <span className="material-symbols-outlined text-[18px]">send</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: AI & KUOTA */}
        {activeTab === 'AI' && <AiPanel />}

        {/* TAB 6: VERIFIKASI ULASAN (PRD v2 §4 & §9) */}
        {activeTab === 'REVIEWS' && (
          <div className="bg-surface-container-low border border-outline-variant/20 rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-lg text-on-surface">Verifikasi Ulasan</h2>
                <p className="text-xs text-on-surface-variant">
                  Hanya ulasan berstatus <strong>APPROVED</strong> yang tampil di halaman publik
                  <span className="font-mono"> /ulasan</span>.
                </p>
              </div>
              <div className="flex items-center gap-1.5 p-1 rounded-xl bg-surface-container">
                {(['PENDING', 'APPROVED', 'REJECTED', 'ALL'] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setReviewStatus(s)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      reviewStatus === s
                        ? 'bg-secondary text-on-secondary'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {reviewNotice && (
              <p className="rounded-lg bg-surface-container p-2.5 text-xs text-on-surface-variant">
                {reviewNotice}
              </p>
            )}

            {reviews.length === 0 ? (
              <p className="rounded-xl border border-dashed border-outline-variant/30 p-8 text-center text-xs text-on-surface-variant">
                Tidak ada ulasan dengan status ini.
              </p>
            ) : (
              <ul className="space-y-3">
                {reviews.map((r) => (
                  <li
                    key={r.id}
                    className="rounded-xl border border-outline-variant/20 bg-surface-container/40 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-on-surface">{r.nama}</span>
                          <span className="text-[13px] text-[#F5A524]">{'★'.repeat(r.rating)}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              r.status === 'APPROVED'
                                ? 'bg-secondary-container text-on-secondary-container'
                                : r.status === 'REJECTED'
                                  ? 'bg-error-container text-on-error-container'
                                  : 'bg-tertiary-container text-on-tertiary-container'
                            }`}
                          >
                            {r.status}
                          </span>
                          {r.bookingId && (
                            <span className="rounded bg-surface-container px-1.5 py-0.5 text-[10px] font-semibold text-on-surface-variant">
                              booking terverifikasi
                            </span>
                          )}
                        </div>
                        <p className="mt-2 max-w-3xl text-xs leading-relaxed text-on-surface-variant">
                          {r.komentar}
                        </p>
                        <p className="mt-1 text-[10px] text-on-surface-variant">
                          {new Date(r.createdAt).toLocaleString('id-ID', {
                            timeZone: 'Asia/Jakarta',
                          })}{' '}
                          WIB · sumber: {r.source}
                          {r.reviewedBy ? ` · diverifikasi: ${r.reviewedBy}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {r.status !== 'APPROVED' && (
                          <button
                            onClick={() => handleSetReviewStatus(r.id, 'APPROVED')}
                            className="rounded-lg bg-secondary px-2.5 py-1.5 text-[11px] font-bold text-on-secondary"
                          >
                            Setujui
                          </button>
                        )}
                        {r.status !== 'REJECTED' && (
                          <button
                            onClick={() => handleSetReviewStatus(r.id, 'REJECTED')}
                            className="rounded-lg bg-error-container px-2.5 py-1.5 text-[11px] font-bold text-on-error-container"
                          >
                            Tolak
                          </button>
                        )}
                        {r.status !== 'PENDING' && (
                          <button
                            onClick={() => handleSetReviewStatus(r.id, 'PENDING')}
                            className="rounded-lg bg-surface-container px-2.5 py-1.5 text-[11px] font-bold text-on-surface"
                          >
                            Tunda
                          </button>
                        )}
                        <button
                          onClick={() => handleDeleteReview(r.id)}
                          className="rounded-lg p-1.5 text-on-surface-variant hover:text-error"
                          title="Hapus ulasan"
                        >
                          <span className="material-symbols-outlined text-[17px]">delete</span>
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* TAB 6: AUDIT LOG (PRD v2 §2) */}
        {activeTab === 'AUDIT' && (
          <div className="bg-surface-container-low border border-outline-variant/20 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-lg text-on-surface">Audit Log</h2>
                <p className="text-xs text-on-surface-variant">
                  Jejak aksi yang mengubah data: blokir slot, pegawai, pengeluaran, pembayaran,
                  dan verifikasi ulasan.
                </p>
              </div>
              <button
                onClick={loadAudit}
                className="flex items-center gap-1.5 rounded-lg bg-surface-container px-3 py-1.5 text-xs font-bold text-on-surface hover:bg-surface-container-high"
              >
                <span className="material-symbols-outlined text-[16px]">refresh</span>
                {auditLoading ? 'Memuat…' : 'Muat ulang'}
              </button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-outline-variant/20">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-container text-on-surface-variant uppercase text-[11px] font-semibold border-b border-outline-variant/20">
                  <tr>
                    <th className="px-4 py-3">Waktu</th>
                    <th className="px-4 py-3">Aksi</th>
                    <th className="px-4 py-3">Entitas</th>
                    <th className="px-4 py-3">Pelaku</th>
                    <th className="px-4 py-3">Detail</th>
                    <th className="px-4 py-3">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/15">
                  {auditRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-on-surface-variant">
                        {auditLoading ? 'Memuat audit log…' : 'Belum ada aktivitas tercatat.'}
                      </td>
                    </tr>
                  ) : (
                    auditRows.map((a) => (
                      <tr key={a.id} className="hover:bg-surface-container/40 transition-colors">
                        <td className="px-4 py-2.5 font-mono text-[11px] text-on-surface-variant">
                          {new Date(a.createdAt).toLocaleString('id-ID', {
                            timeZone: 'Asia/Jakarta',
                          })}
                        </td>
                        <td className="px-4 py-2.5">
                          <span className="rounded bg-surface-container px-2 py-0.5 text-[10px] font-bold text-on-surface">
                            {a.action}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-on-surface-variant">
                          {a.entity}
                          {a.entityId ? ` · ${a.entityId.slice(0, 12)}` : ''}
                        </td>
                        <td className="px-4 py-2.5 text-on-surface">
                          {a.actorName ?? '—'}
                          <span className="ml-1 text-[10px] text-on-surface-variant">
                            {a.actorRole ?? ''}
                          </span>
                        </td>
                        <td className="max-w-[320px] truncate px-4 py-2.5 font-mono text-[10px] text-on-surface-variant">
                          {a.metadata ? JSON.stringify(a.metadata) : '—'}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[10px] text-on-surface-variant">
                          {a.ip ?? '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

      </main>
    </div>
  );
}
