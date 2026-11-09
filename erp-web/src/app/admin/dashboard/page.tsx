'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { signOut } from 'next-auth/react';
import { determineSlotColor } from '@/modules/calendar/color-logic';
import type { TransactionExportRow } from '@/lib/types';
import AiPanel from './ai-panel';
import HrisPanel from './hris-panel';
import PayrollPanel from './payroll-panel';
import FinanceOpsPanel from './finance-ops-panel';
import SecurityPanel from './security-panel';
import LandingCmsPanel from './landing-cms-panel';
import { todayISO } from '@/lib/date';

interface SlotData {
  hour: number;
  status: 'AVAILABLE' | 'BOOKED' | 'BLOCKED';
  bookedBy?: string;
  price?: number;
}

/** Bentuk slot yang dikirim API kalender. */
interface ApiSlot {
  hour: number;
  status: 'AVAILABLE' | 'BOOKED' | 'BLOCKED';
  bookedBy?: string;
  price?: number;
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

/** Ringkasan dua buku kas dari `/api/v1/analytics/ledgers`. */
interface CashLedgerRow {
  ledgerId: 'KAS_PARKIR' | 'KAS_LAPANGAN';
  name: string;
  sheetTab: string;
  income: number;
  expense: number;
  net: number;
  transactions: number;
}

/** Baris pengeluaran dari `/api/v1/analytics/expenses`. */interface ExpenseRow {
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
  createdAt: string;
}

/** Ringkas metadata audit agar bisa dibaca operator, bukan JSON teknis. */
const auditSummary = (metadata: unknown) => {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return 'Aktivitas sistem tercatat.';
  const value = metadata as Record<string, unknown>;
  const parts: string[] = [];
  if (value.field) parts.push(`Lapangan ${value.field}`);
  if (value.date) parts.push(`Tanggal ${value.date}`);
  if (value.hour !== undefined) parts.push(`Jam ${String(value.hour).padStart(2, '0')}:00`);
  if (value.amount !== undefined) parts.push(`Nominal Rp ${Number(value.amount).toLocaleString('id-ID')}`);
  if (value.nominal !== undefined) parts.push(`Nominal Rp ${Number(value.nominal).toLocaleString('id-ID')}`);
  if (value.description) parts.push(String(value.description));
  if (value.reason) parts.push(`Alasan: ${String(value.reason)}`);
  if (value.message) parts.push(String(value.message));
  return parts.length ? parts.join(' · ') : 'Aktivitas sistem tercatat.';
};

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

/** Tahap pembayaran DP/pelunasan dari `/api/v1/bookings/[code]/installments`. */
interface BookingInstallmentRow {
  id: string;
  kind: 'DP' | 'SETTLEMENT';
  amount: number;
  status: string;
  paymentMethod: string | null;
  proofUrl: string | null;
  note: string | null;
  verifiedBy: string | null;
}

interface BookingInstallmentInfo {
  totalAmount: number;
  verifiedAmount: number;
  remainingAmount: number;
  installments: BookingInstallmentRow[];
}

/** Hari libur dari `/api/v1/holidays`. */interface HolidayRow {
  id: string;
  date: string;
  name: string;
}

type AdminTab = 'DASHBOARD' | 'CALENDAR' | 'FINANCE' | 'HRIS' | 'PAYROLL' | 'LANDING_CMS' | 'WA_SIMULATOR' | 'AI' | 'REVIEWS' | 'AUDIT';

const BOOKING_STATUS_LABEL: Record<string, string> = {
  PENDING: 'Menunggu',
  PAID: 'Terkonfirmasi',
  CANCELLED: 'Dibatalkan',
  EXPIRED: 'Kedaluwarsa',
};

const PAYMENT_STATUS_LABEL: Record<string, string> = {
  PENDING: 'Belum dibayar',
  PAID: 'Lunas',
  FAILED: 'Gagal',
  EXPIRED: 'Kedaluwarsa',
  CANCELLED: 'Dibatalkan',
};

const BOOKINGS_PER_PAGE = 6;

const bookingStatusClass = (status: string) =>
  status === 'PAID'
    ? 'bg-secondary-container text-on-secondary-container'
    : status === 'PENDING'
      ? 'bg-tertiary-container text-on-tertiary-container'
      : 'bg-surface-container text-on-surface-variant';

const paymentStatusClass = (status: string | null) =>
  status === 'PAID'
    ? 'bg-secondary-container text-on-secondary-container'
    : status === 'PENDING'
      ? 'bg-tertiary-container text-on-tertiary-container'
      : 'bg-surface-container text-on-surface-variant';

const ADMIN_NAV: Array<{ id: AdminTab; label: string; icon: string; group: 'OPERASIONAL' | 'SISTEM' }> = [
  { id: 'DASHBOARD', label: 'Dashboard', icon: 'dashboard', group: 'OPERASIONAL' },
  { id: 'CALENDAR', label: 'Jadwal Lapangan', icon: 'calendar_month', group: 'OPERASIONAL' },
  { id: 'FINANCE', label: 'Keuangan', icon: 'query_stats', group: 'OPERASIONAL' },
  { id: 'HRIS', label: 'Karyawan & Shift', icon: 'badge', group: 'OPERASIONAL' },
  { id: 'PAYROLL', label: 'Penggajian', icon: 'payments', group: 'OPERASIONAL' },
  { id: 'LANDING_CMS', label: 'CMS Landing', icon: 'palette', group: 'OPERASIONAL' },
  { id: 'REVIEWS', label: 'Ulasan', icon: 'reviews', group: 'OPERASIONAL' },
  { id: 'WA_SIMULATOR', label: 'WhatsApp', icon: 'smart_toy', group: 'SISTEM' },
  { id: 'AI', label: 'AI & Kuota', icon: 'key', group: 'SISTEM' },
  { id: 'AUDIT', label: 'Audit Log', icon: 'history', group: 'SISTEM' },
];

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
  // Deteksi sesi yang diputus (kick-all-devices) saat dashboard dibuka.
  useEffect(() => {
    fetch('/api/auth/session-check', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (data && data.valid === false) {
          void signOut({ callbackUrl: '/login?reason=session-revoked' });
        }
      })
      .catch(() => undefined);
  }, []);

  // Tanggal operasional aktif mengikuti WIB, bukan tanggal contoh lama.
  const [selectedDate, setSelectedDate] = useState(todayISO);
  // Filter tampilan operasional (tidak mengubah data yang dimuat).
  const [calendarField, setCalendarField] = useState<'ALL' | 'A' | 'B'>('ALL');
  const [calendarAction, setCalendarAction] = useState<'BOOK' | 'BLOCK'>('BOOK');
  const [selectedCalendarSlots, setSelectedCalendarSlots] = useState<string[]>([]);
  const [bookingSearch, setBookingSearch] = useState('');
  const [bookingStatusFilter, setBookingStatusFilter] = useState('ALL');
  const [bookingPaymentFilter, setBookingPaymentFilter] = useState('ALL');
  const [bookingPage, setBookingPage] = useState(1);
  const [txSearch, setTxSearch] = useState('');
  const [txCategory, setTxCategory] = useState('ALL');
  const [txLedger, setTxLedger] = useState<'ALL' | 'KAS_PARKIR' | 'KAS_LAPANGAN'>('ALL');
  const [txPage, setTxPage] = useState(1);

  // Periode ringkasan keuangan: harian, 7 hari terakhir, atau bulan berjalan.
  const [summaryPeriod, setSummaryPeriod] = useState<'DAILY' | 'WEEKLY' | 'MONTHLY'>('DAILY');

  // Slot Lapangan A & B + keuangan — semuanya diambil dari API (PostgreSQL)
  const [slotsFieldA, setSlotsFieldA] = useState<SlotData[]>([]);
  const [slotsFieldB, setSlotsFieldB] = useState<SlotData[]>([]);
  const [parkingRevenue, setParkingRevenue] = useState(0);
  const [recentTransactions, setRecentTransactions] = useState<TransactionExportRow[]>([]);
  const [financeSummary, setFinanceSummary] = useState<FinanceSummary | null>(null);
  const [cashLedgers, setCashLedgers] = useState<CashLedgerRow[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [newExpense, setNewExpense] = useState({
    kategori: 'OPERASIONAL',
    deskripsi: '',
    nominal: '',
    metode: 'TUNAI',
  });
  const [expenseMessage, setExpenseMessage] = useState('');
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [editExpense, setEditExpense] = useState({
    kategori: 'OPERASIONAL',
    deskripsi: '',
    nominal: '',
    metode: 'TUNAI',
  });
  const [expenseProof, setExpenseProof] = useState<File | null>(null);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [reviewStatus, setReviewStatus] = useState<'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL'>(
    'ALL'
  );
  const [reviewNotice, setReviewNotice] = useState('');
  const [adminReviewForm, setAdminReviewForm] = useState({
    nama: '',
    rating: 5,
    komentar: '',
  });
  const [auditRows, setAuditRows] = useState<AuditRow[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [adminBookings, setAdminBookings] = useState<AdminBookingRow[]>([]);
  const [bookingNotice, setBookingNotice] = useState('');
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [rescheduleForm, setRescheduleForm] = useState({ date: '', startHour: 19, endHour: 21 });
  const [manualBookingOpen, setManualBookingOpen] = useState(false);
  const [manualBooking, setManualBooking] = useState({
    field: 'A' as 'A' | 'B',
    date: todayISO(),
    startHour: 19,
    endHour: 21,
    customerName: '',
    customerPhone: '',
  });
  const [paymentConfirmId, setPaymentConfirmId] = useState<string | null>(null);
  const [manualPayment, setManualPayment] = useState({ method: 'TRANSFER', note: '', proof: null as File | null });
  const [installmentInfo, setInstallmentInfo] = useState<Record<string, BookingInstallmentInfo>>({});
  const [paymentStage, setPaymentStage] = useState<'DP' | 'SETTLEMENT'>('DP');
  const [holidays, setHolidays] = useState<HolidayRow[]>([]);
  const [newHoliday, setNewHoliday] = useState({ date: '', name: '' });
  const [holidayNotice, setHolidayNotice] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Muat kalender + ringkasan keuangan + daftar transaksi dari server.
  const loadDashboard = useCallback(async (date: string) => {
    setIsLoading(true);
    try {
      // Bangun query ringkasan sesuai periode terpilih.
      let summaryQuery = `date=${date}`;
      let ledgerQuery = `start=${date}&end=${date}`;
      if (summaryPeriod !== 'DAILY') {
        const end = new Date(`${date}T00:00:00.000Z`);
        const start =
          summaryPeriod === 'WEEKLY'
            ? new Date(end.getTime() - 6 * 86_400_000)
            : new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 1));
        const iso = (d: Date) => d.toISOString().slice(0, 10);
        summaryQuery = `start=${iso(start)}&end=${iso(end)}&period=${summaryPeriod}`;
        ledgerQuery = `start=${iso(start)}&end=${iso(end)}`;
      }

      const [calRes, sumRes, txRes, expRes, bookRes, holRes, ledgerRes] = await Promise.all([
        fetch(`/api/v1/calendar?date=${date}`),
        fetch(`/api/v1/analytics/summary?${summaryQuery}`),
        fetch(`/api/v1/analytics/transactions?date=${date}`),
        fetch(`/api/v1/analytics/expenses?date=${date}`),
        fetch(`/api/v1/bookings?scope=admin&date=${date}`),
        fetch(`/api/v1/holidays`),
        fetch(`/api/v1/analytics/ledgers?${ledgerQuery}`),
      ]);
      const cal = await calRes.json();
      const sum = await sumRes.json();
      const tx = await txRes.json();
      const exp = await expRes.json();
      const book = await bookRes.json();
      const hol = await holRes.json();
      const led = await ledgerRes.json();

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
      if (led?.success) setCashLedgers(led.ledgers as CashLedgerRow[]);
    } finally {
      setIsLoading(false);
    }
  }, [summaryPeriod]);

  useEffect(() => {
    loadDashboard(selectedDate);
  }, [selectedDate, loadDashboard]);

  // Tab aktif
  const [activeTab, setActiveTab] = useState<AdminTab>('DASHBOARD');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Booking dari web, WhatsApp bot, maupun input admin memakai tabel slot yang
  // sama. Saat tab kalender terbuka, muat ulang berkala agar perubahan dari
  // kanal lain langsung terlihat tanpa refresh halaman.
  useEffect(() => {
    if (activeTab !== 'CALENDAR') return;
    const timer = window.setInterval(() => void loadDashboard(selectedDate), 20_000);
    return () => window.clearInterval(timer);
  }, [activeTab, selectedDate, loadDashboard]);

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
      text: 'Halo! Saya KM7 Arena Bot. Silakan kirim pertanyaan seputar jadwal dan booking lapangan.',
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
  const bookingCount = financeSummary?.bookingCount ?? 0;
  const periodLabel =
    summaryPeriod === 'DAILY' ? 'Tanggal terpilih' : summaryPeriod === 'WEEKLY' ? '7 hari sampai tanggal terpilih' : 'Bulan sampai tanggal terpilih';

  // Okupansi dihitung dari slot yang benar-benar terisi booking.
  const occupiedCount = slotsFieldA
    .concat(slotsFieldB)
    .filter((s) => s.status === 'BOOKED').length;
  const totalSlots = slotsFieldA.length + slotsFieldB.length;
  const occupancyPct = totalSlots > 0 ? Math.round((occupiedCount / totalSlots) * 100) : 0;
  const bookedA = slotsFieldA.filter((s) => s.status === 'BOOKED').length;
  const bookedB = slotsFieldB.filter((s) => s.status === 'BOOKED').length;
  const totalSlotsA = slotsFieldA.length || 1;
  const totalSlotsB = slotsFieldB.length || 1;
  const occupancyA = Math.round((bookedA / totalSlotsA) * 100);
  const occupancyB = Math.round((bookedB / totalSlotsB) * 100);

  // Komposisi pendapatan & status booking untuk dashboard ringkasan.
  const parkingRevenueValue = financeSummary?.totalExternalRevenue.parking ?? 0;
  const otherRevenueValue = financeSummary?.totalExternalRevenue.others ?? 0;
  const revenueSegments = [
    { label: 'Booking Lapangan', value: totalBookingRev, color: '#42834B' },
    { label: 'Parkir', value: parkingRevenueValue, color: '#D97706' },
    { label: 'Lainnya', value: otherRevenueValue, color: '#64748B' },
  ].filter((segment) => segment.value > 0);
  const revenueChartTotal = revenueSegments.reduce((sum, segment) => sum + segment.value, 0);
  const revenueGradient = (() => {
    if (revenueSegments.length === 0 || revenueChartTotal === 0) {
      return 'conic-gradient(#E2E8F0 0% 100%)';
    }
    let cursor = 0;
    const stops = revenueSegments.map((segment) => {
      const start = cursor;
      cursor += (segment.value / revenueChartTotal) * 100;
      return `${segment.color} ${start}% ${cursor}%`;
    });
    return `conic-gradient(${stops.join(', ')})`;
  })();
  const bookingStatusCounts = {
    PAID: adminBookings.filter((booking) => booking.status === 'PAID').length,
    PENDING: adminBookings.filter((booking) => booking.status === 'PENDING').length,
    CANCELLED: adminBookings.filter((booking) => booking.status === 'CANCELLED').length,
  };

  // Navigasi tanggal operasional tanpa reload halaman.
  const shiftSelectedDate = (days: number) => {
    const next = new Date(`${selectedDate}T00:00:00.000Z`);
    next.setUTCDate(next.getUTCDate() + days);
    setSelectedDate(next.toISOString().slice(0, 10));
  };

  // Filter & pagination daftar booking (hanya memengaruhi tampilan).
  const normalizedSearch = bookingSearch.trim().toLowerCase();
  const filteredBookings = adminBookings.filter((b) => {
    if (bookingStatusFilter !== 'ALL' && b.status !== bookingStatusFilter) return false;
    if (bookingPaymentFilter !== 'ALL' && (b.paymentStatus ?? 'NONE') !== bookingPaymentFilter) return false;
    if (!normalizedSearch) return true;
    return [b.bookingCode, b.customerName, b.customerPhone, b.fieldName]
      .join(' ')
      .toLowerCase()
      .includes(normalizedSearch);
  });
  const bookingPageCount = Math.max(1, Math.ceil(filteredBookings.length / BOOKINGS_PER_PAGE));
  const safeBookingPage = Math.min(bookingPage, bookingPageCount);
  const pagedBookings = filteredBookings.slice(
    (safeBookingPage - 1) * BOOKINGS_PER_PAGE,
    safeBookingPage * BOOKINGS_PER_PAGE
  );
  const visibleFields: Array<'A' | 'B'> =
    calendarField === 'ALL' ? ['A', 'B'] : [calendarField];
  const holidayDateSet = new Set(holidays.map((holiday) => holiday.date));
  const isHoliday = holidayDateSet.has(selectedDate);
  const fieldAClosedAllDay =
    (slotsFieldA.length > 0 && slotsFieldA.every((slot) => slot.status === 'BLOCKED')) ||
    (isHoliday && bookedA === 0);
  const fieldBClosedAllDay =
    (slotsFieldB.length > 0 && slotsFieldB.every((slot) => slot.status === 'BLOCKED')) ||
    (isHoliday && bookedB === 0);

  // Filter tabel transaksi (tampilan saja).
  const TX_PER_PAGE = 8;
  const txCategories = Array.from(new Set(recentTransactions.map((tx) => tx.Kategori)));
  const normalizedTxSearch = txSearch.trim().toLowerCase();
  const filteredTransactions = recentTransactions.filter((tx) => {
    if (txCategory !== 'ALL' && tx.Kategori !== txCategory) return false;
    const ledger = String(tx.Kategori).toUpperCase().includes('PARKIR')
      ? 'KAS_PARKIR'
      : 'KAS_LAPANGAN';
    if (txLedger !== 'ALL' && ledger !== txLedger) return false;
    if (!normalizedTxSearch) return true;
    return [tx.Deskripsi, tx.Sumber, tx.Metode, tx.Tanggal]
      .join(' ')
      .toLowerCase()
      .includes(normalizedTxSearch);
  });
  const txPageCount = Math.max(1, Math.ceil(filteredTransactions.length / TX_PER_PAGE));
  const safeTxPage = Math.min(txPage, txPageCount);
  const pagedTransactions = filteredTransactions.slice(
    (safeTxPage - 1) * TX_PER_PAGE,
    safeTxPage * TX_PER_PAGE
  );
  const txRevenue = recentTransactions.reduce((sum, tx) => sum + Math.max(tx.Nominal, 0), 0);
  const txExpense = expenses.reduce((sum, ex) => sum + Math.max(ex.nominal, 0), 0);
  const txChartTotal = Math.max(txRevenue + txExpense, 1);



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

  const selectAllAvailableSlots = (field: 'A' | 'B') => {
    const slots = field === 'A' ? slotsFieldA : slotsFieldB;
    const keys = slots.filter((slot) => slot.status !== 'BOOKED').map((slot) => `${field}-${slot.hour}`);
    setSelectedCalendarSlots((current) => Array.from(new Set([...current, ...keys])));
  };

  const clearSelectedCalendarSlots = () => setSelectedCalendarSlots([]);

  const applySelectedSlotAction = async (action: 'BLOCK' | 'UNBLOCK') => {
    if (!selectedCalendarSlots.length) {
      setBookingNotice('Pilih slot terlebih dahulu dengan tombol Pilih Semua pada lapangan terkait.');
      return;
    }
    const label = action === 'BLOCK' ? 'blokir' : 'buka kembali';
    if (!window.confirm(`${label[0].toUpperCase()}${label.slice(1)} ${selectedCalendarSlots.length} slot terpilih? Slot booking tidak akan diubah.`)) return;
    await Promise.all(selectedCalendarSlots.map(async (key) => {
      const [field, hour] = key.split('-') as ['A' | 'B', string];
      await fetch('/api/v1/calendar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ field, date: selectedDate, hour: Number(hour), action, reason: 'Blokir Admin' }) });
    }));
    setSelectedCalendarSlots([]);
    setBookingNotice(`${selectedCalendarSlots.length} slot berhasil diproses.`);
    await loadDashboard(selectedDate);
  };

  const openManualBooking = (field: 'A' | 'B', hour: number) => {
    setManualBooking({
      field,
      date: selectedDate,
      startHour: hour,
      endHour: Math.min(hour + 2, 24),
      customerName: '',
      customerPhone: '',
    });
    setManualBookingOpen(true);
    setBookingNotice('');
  };

  const handleCalendarSlotClick = (field: 'A' | 'B', slot: SlotData) => {
    if (slot.status === 'BOOKED') {
      const booking = adminBookings.find(
        (item) => item.fieldCode === field && item.startHour <= slot.hour && item.endHour > slot.hour
      );
      if (booking) {
        setRescheduleId(booking.id);
        setRescheduleForm({ date: booking.date, startHour: booking.startHour, endHour: booking.endHour });
        setBookingNotice(`Booking ${booking.bookingCode} dipilih. Ubah tanggal atau jamnya dari tabel booking.`);
        document.getElementById(`booking-${booking.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }
    if (calendarAction === 'BOOK') {
      openManualBooking(field, slot.hour);
      return;
    }
    void handleToggleSlot(field, slot.hour);
  };

  const handleManualBooking = async (event: React.FormEvent) => {
    event.preventDefault();
    setBookingNotice('');
    if (!manualBooking.customerName.trim() || !manualBooking.customerPhone.trim()) {
      setBookingNotice('Nama pelanggan dan nomor WhatsApp wajib diisi.');
      return;
    }
    if (manualBooking.endHour <= manualBooking.startHour) {
      setBookingNotice('Jam selesai harus lebih besar dari jam mulai.');
      return;
    }

    try {
      const res = await fetch('/api/v1/bookings/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(manualBooking),
      });
      const data = await res.json();
      setBookingNotice(data.message ?? (data.success ? 'Booking manual tersimpan.' : 'Gagal membuat booking manual.'));
      if (data.success) {
        setManualBookingOpen(false);
        await loadDashboard(selectedDate);
      }
    } catch (err: any) {
      setBookingNotice(`Gagal: ${err.message}`);
    }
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

  // Koreksi pengeluaran yang sudah tercatat.
  const handleUpdateExpense = async (e: React.FormEvent, id: string) => {
    e.preventDefault();
    setExpenseMessage('');
    try {
      const res = await fetch('/api/v1/analytics/expenses', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          kategori: editExpense.kategori,
          deskripsi: editExpense.deskripsi.trim(),
          nominal: Number(editExpense.nominal),
          metode: editExpense.metode,
        }),
      });
      const data = await res.json();
      setExpenseMessage(data.message ?? (data.success ? 'Pengeluaran diperbarui.' : 'Gagal memperbarui.'));
      if (data.success) {
        setEditingExpenseId(null);
        await loadDashboard(selectedDate);
      }
    } catch (err: any) {
      setExpenseMessage(`Gagal memperbarui: ${err.message}`);
    }
  };

  // Batalkan pembayaran DP/pelunasan yang sudah terverifikasi (reversal).
  const handleVoidInstallment = async (b: AdminBookingRow, item: BookingInstallmentRow) => {
    if (
      !window.confirm(
        `Batalkan pembayaran ${item.kind === 'DP' ? 'DP' : 'Pelunasan'} Rp ${item.amount.toLocaleString('id-ID')} untuk ${b.bookingCode}?\nSaldo ledger akan dikurangi lewat baris reversal.`
      )
    ) {
      return;
    }
    setBookingNotice('');
    try {
      const res = await fetch(`/api/v1/bookings/${encodeURIComponent(b.bookingCode)}/installments`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ installmentId: item.id, action: 'VOID', note: 'Reversal oleh admin' }),
      });
      const data = await res.json();
      setBookingNotice(data.message ?? (data.success ? 'Pembayaran dibatalkan.' : 'Gagal membatalkan.'));
      if (data.success) {
        await loadInstallments(b.bookingCode);
        await loadDashboard(selectedDate);
      }
    } catch (err: any) {
      setBookingNotice(`Gagal: ${err.message}`);
    }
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

  const loadInstallments = async (bookingCode: string) => {
    try {
      const res = await fetch(`/api/v1/bookings/${encodeURIComponent(bookingCode)}/installments`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (data.success) {
        setInstallmentInfo((prev) => ({
          ...prev,
          [bookingCode]: {
            totalAmount: data.totalAmount,
            verifiedAmount: data.verifiedAmount,
            remainingAmount: data.remainingAmount,
            installments: data.installments,
          },
        }));
        const dp = data.installments.find((item: BookingInstallmentRow) => item.kind === 'DP');
        const settlement = data.installments.find(
          (item: BookingInstallmentRow) => item.kind === 'SETTLEMENT'
        );
        setPaymentStage(
          dp && dp.status !== 'VERIFIED' ? 'DP' : settlement ? 'SETTLEMENT' : 'DP'
        );
      }
    } catch {
      /* detail pembayaran opsional; form tetap bisa dipakai */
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
        body: JSON.stringify({ paymentMethod: manualPayment.method, proofUrl, note: manualPayment.note, paymentStage }),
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

  // Admin boleh menambahkan ulasan langsung tanpa antrean verifikasi.
  const handleCreateReview = async (event: React.FormEvent) => {
    event.preventDefault();
    setReviewNotice('');
    try {
      const res = await fetch('/api/v1/reviews?scope=admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(adminReviewForm),
      });
      const data = await res.json();
      setReviewNotice(data.message ?? (data.success ? 'Ulasan ditambahkan.' : 'Gagal menambahkan ulasan.'));
      if (data.success) {
        setAdminReviewForm({ nama: '', rating: 5, komentar: '' });
        setReviewStatus('APPROVED');
        await loadReviews('APPROVED');
        await loadAudit();
      }
    } catch (err: any) {
      setReviewNotice(`Gagal: ${err.message}`);
    }
  };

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

  const handleResetFinance = async () => {
    const confirmation = window.prompt(
      'Tindakan ini menghapus transaksi manual/eksternal, pengeluaran, transfer, dan tutup buku. Data booking tidak dihapus.\n\nKetik HAPUS SEMUA DATA KEUANGAN untuk melanjutkan:'
    );
    if (confirmation === null) return;
    try {
      const res = await fetch('/api/v1/analytics/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmation }),
      });
      const data = await res.json();
      setSyncNotice(data.message ?? 'Reset data keuangan selesai.');
      if (data.success) await loadDashboard(selectedDate);
    } catch (err: any) {
      setSyncNotice(`Reset gagal: ${err.message}`);
    }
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
    <div className="km7-app-shell min-h-screen text-on-surface">
      {/* Bilah tipis penanda data sedang dimuat (ganti tanggal / buka tab). */}
      {isLoading && <div className="fixed inset-x-0 top-0 z-50 h-0.5 animate-pulse bg-secondary" />}

      <aside className="fixed inset-y-0 left-0 z-50 hidden w-64 flex-col border-r border-[#E0E9E4] bg-white px-3 py-5 lg:flex">
        <Link href="/" className="mx-1 flex items-center gap-3 rounded-2xl bg-[#082A1E] px-3 py-3 text-white shadow-[0_10px_24px_rgba(8,42,30,0.18)]">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/12 text-[#8CF1C2]"><span className="material-symbols-outlined">sports_soccer</span></span>
          <span><strong className="block text-base tracking-tight">KM7</strong><span className="text-[9px] font-bold uppercase tracking-[0.16em] text-white/60">Minisoccer ERP</span></span>
        </Link>
        {(['OPERASIONAL', 'SISTEM'] as const).map((group) => (
          <div key={group} className="mt-7">
            <p className="px-3 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#8A9A90]">{group}</p>
            <nav className="mt-2 space-y-1" aria-label={group}>
              {ADMIN_NAV.filter((item) => item.group === group).map((item) => (
                <button key={item.id} onClick={() => setActiveTab(item.id)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-bold transition ${activeTab === item.id ? 'bg-[#E8F7F1] text-[#087354] shadow-sm' : 'text-[#66766D] hover:bg-[#F3F7F4] hover:text-[#10231B]'}`}>
                  <span className="material-symbols-outlined text-[19px]">{item.icon}</span>{item.label}
                </button>
              ))}
            </nav>
          </div>
        ))}
        <div className="mt-auto border-t border-[#E6EEE9] pt-4">
          <div className="mb-3 flex items-center gap-2 px-3"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E8F7F1] text-[#087354]"><span className="material-symbols-outlined text-[17px]">admin_panel_settings</span></span><span className="text-xs"><strong className="block text-on-surface">Administrator</strong><span className="text-on-surface-variant">Akun internal KM7</span></span></div>
          <button onClick={() => signOut({ callbackUrl: '/login' })} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-on-surface-variant transition hover:bg-error-container hover:text-error"><span className="material-symbols-outlined text-[19px]">logout</span>Keluar</button>
        </div>
      </aside>

      {sidebarOpen && <button aria-label="Tutup menu" onClick={() => setSidebarOpen(false)} className="fixed inset-0 z-40 bg-slate-900/35 lg:hidden" />}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-outline-variant bg-white px-3 py-5 shadow-xl transition-transform duration-200 lg:hidden ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center justify-between px-3"><span className="flex items-center gap-2 text-on-surface"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary-container text-secondary"><span className="material-symbols-outlined">sports_soccer</span></span><span><strong className="block text-base tracking-tight">KM7</strong><span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-on-surface-variant">Minisoccer ERP</span></span></span><button onClick={() => setSidebarOpen(false)} className="rounded-lg p-2 text-on-surface-variant hover:bg-surface-container"><span className="material-symbols-outlined">close</span></button></div>
        {(['OPERASIONAL', 'SISTEM'] as const).map((group) => <div key={group} className="mt-6"><p className="px-3 text-[10px] font-bold uppercase tracking-[0.13em] text-on-surface-variant">{group}</p><nav className="mt-2 space-y-1">{ADMIN_NAV.filter((item) => item.group === group).map((item) => <button key={item.id} onClick={() => { setActiveTab(item.id); setSidebarOpen(false); }} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold ${activeTab === item.id ? 'bg-secondary-container text-on-secondary-container' : 'text-on-surface-variant hover:bg-surface-container'}`}><span className="material-symbols-outlined">{item.icon}</span>{item.label}</button>)}</nav></div>)}
        <button onClick={() => signOut({ callbackUrl: '/login' })} className="mt-auto flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-on-surface-variant hover:bg-error-container hover:text-error"><span className="material-symbols-outlined">logout</span>Keluar</button>
      </aside>

      <div className="min-h-screen lg:pl-64">
        <header className="sticky top-0 z-30 flex min-h-[76px] items-center justify-between gap-3 border-b border-[#E2EBE5] bg-white/[0.88] px-4 py-3 backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3"><button onClick={() => setSidebarOpen(true)} className="rounded-xl p-2 text-on-surface-variant hover:bg-surface-container lg:hidden"><span className="material-symbols-outlined">menu</span></button><div><p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#0B8A66]">Ruang kerja admin</p><h1 className="truncate text-xl font-extrabold tracking-[-0.03em] text-[#10231B]">{ADMIN_NAV.find((item) => item.id === activeTab)?.label}</h1></div></div>
          <div className="flex items-center gap-2">
            {isLoading && <span className="hidden text-[11px] font-semibold text-secondary sm:inline">Memuat data…</span>}
            <label className="sr-only" htmlFor="dashboard-date">Tanggal operasional</label>
            <input id="dashboard-date" type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} className="rounded-xl border border-[#D8E5DE] bg-white px-3 py-2 text-xs font-semibold text-on-surface outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/15" />
            <span className="hidden h-10 w-10 items-center justify-center rounded-xl bg-[#E8F7F1] text-[#087354] sm:flex"><span className="material-symbols-outlined text-[18px]">admin_panel_settings</span></span>
          </div>
        </header>

        <main className="mx-auto max-w-[1600px] space-y-6 p-4 sm:p-6 lg:p-8">
        
        {/* TAB DASHBOARD: ringkasan operasional & laporan singkat */}
        {activeTab === 'DASHBOARD' && (
          <div className="space-y-4">
            <div className="km7-premium-card rounded-3xl p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="km7-eyebrow">Pusat kendali hari ini</p><h2 className="mt-1 text-xl font-extrabold tracking-[-0.035em] text-on-surface">Ringkasan Operasional</h2>
                  <p className="mt-0.5 text-xs text-on-surface-variant">
                    {new Date(`${selectedDate}T00:00:00.000Z`).toLocaleDateString('id-ID', {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                      timeZone: 'UTC',
                    })}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 rounded-lg border border-outline-variant p-1">
                    <button
                      type="button"
                      onClick={() => shiftSelectedDate(-1)}
                      aria-label="Hari sebelumnya"
                      className="rounded-md p-1.5 text-on-surface-variant hover:bg-surface-container"
                    >
                      <span className="material-symbols-outlined text-[18px]">chevron_left</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedDate(todayISO())}
                      className="rounded-md px-2.5 py-1.5 text-[11px] font-bold text-on-surface hover:bg-surface-container"
                    >
                      Hari ini
                    </button>
                    <button
                      type="button"
                      onClick={() => shiftSelectedDate(1)}
                      aria-label="Hari berikutnya"
                      className="rounded-md p-1.5 text-on-surface-variant hover:bg-surface-container"
                    >
                      <span className="material-symbols-outlined text-[18px]">chevron_right</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1 rounded-lg bg-surface-container p-1">
                    {([
                      { key: 'DAILY', label: 'Harian' },
                      { key: 'WEEKLY', label: '7 Hari' },
                      { key: 'MONTHLY', label: 'Bulan Ini' },
                    ] as const).map((period) => (
                      <button
                        key={period.key}
                        type="button"
                        onClick={() => setSummaryPeriod(period.key)}
                        className={`rounded-md px-2.5 py-1.5 text-[11px] font-bold transition ${
                          summaryPeriod === period.key
                            ? 'bg-secondary text-on-secondary'
                            : 'text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        {period.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative overflow-hidden rounded-2xl border border-outline-variant/15 bg-white p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-secondary">Omzet</span>
                  <span className="material-symbols-outlined text-secondary">payments</span>
                </div>
                {isLoading ? (
                  <Skeleton className="mt-3 h-7 w-36" />
                ) : (
                  <p className="mt-2 text-2xl font-extrabold text-on-surface">
                    Rp {grandTotalRev.toLocaleString('id-ID')}
                  </p>
                )}
                <p className="mt-1 text-xs text-on-surface-variant">
                  {periodLabel} · Booking Rp {totalBookingRev.toLocaleString('id-ID')}
                </p>
              </div>

              <div className="relative overflow-hidden rounded-2xl border border-outline-variant/15 bg-white p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                    Booking Lunas
                  </span>
                  <span className="material-symbols-outlined text-secondary">confirmation_number</span>
                </div>
                {isLoading ? (
                  <Skeleton className="mt-3 h-7 w-32" />
                ) : (
                  <p className="mt-2 text-2xl font-extrabold text-on-surface">{bookingCount}</p>
                )}
                <p className="mt-1 text-[11px] text-on-surface-variant">
                  Jumlah transaksi booking lunas · {periodLabel.toLowerCase()}
                </p>
              </div>

              <div className="relative overflow-hidden rounded-2xl border border-outline-variant/15 bg-white p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                    Okupansi Lapangan
                  </span>
                  <span className="material-symbols-outlined text-primary">sports_soccer</span>
                </div>
                {isLoading ? (
                  <Skeleton className="mt-3 h-7 w-28" />
                ) : (
                  <p className="mt-2 text-2xl font-extrabold text-on-surface">{occupancyPct}% Terisi</p>
                )}
                <p className="mt-1 text-xs text-on-surface-variant">
                  Lapangan A: {bookedA} slot | Lapangan B: {bookedB} slot
                </p>
              </div>

              <div className="relative overflow-hidden rounded-2xl border border-outline-variant/15 bg-white p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                    Saldo Bersih
                  </span>
                  <span className="material-symbols-outlined text-on-surface-variant">
                    account_balance_wallet
                  </span>
                </div>
                {isLoading ? (
                  <Skeleton className="mt-3 h-7 w-28" />
                ) : (
                  <p
                    className={`mt-2 text-2xl font-extrabold ${
                      netBalance >= 0 ? 'text-on-surface' : 'text-error'
                    }`}
                  >
                    Rp {netBalance.toLocaleString('id-ID')}
                  </p>
                )}
                <p className="mt-1 text-xs text-on-surface-variant">
                  Pendapatan dikurangi pengeluaran · {periodLabel}
                </p>
              </div>
            </div>

            <div className="grid gap-4 xl:grid-cols-3">
              <div className="rounded-2xl border border-outline-variant bg-white p-5 xl:col-span-2">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-on-surface">Komposisi Pendapatan</h3>
                    <p className="text-[11px] text-on-surface-variant">{periodLabel}</p>
                  </div>
                  <span className="material-symbols-outlined text-secondary">donut_large</span>
                </div>
                <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row sm:items-center">
                  <div
                    className="relative h-44 w-44 shrink-0 rounded-full"
                    style={{ background: revenueGradient }}
                    role="img"
                    aria-label={`Total pendapatan Rp ${revenueChartTotal.toLocaleString('id-ID')}`}
                  >
                    <div className="absolute inset-5 flex flex-col items-center justify-center rounded-full bg-white text-center">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
                        Total
                      </span>
                      <span className="text-lg font-extrabold text-on-surface">
                        Rp {revenueChartTotal.toLocaleString('id-ID')}
                      </span>
                    </div>
                  </div>
                  <div className="w-full space-y-3">
                    {revenueSegments.length === 0 ? (
                      <p className="rounded-lg bg-surface-container px-3 py-4 text-center text-xs text-on-surface-variant">
                        Belum ada pendapatan pada periode ini.
                      </p>
                    ) : (
                      revenueSegments.map((segment) => (
                        <div key={segment.label}>
                          <div className="flex items-center justify-between gap-3 text-xs">
                            <span className="flex items-center gap-2 font-semibold text-on-surface">
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: segment.color }}
                              />
                              {segment.label}
                            </span>
                            <span className="font-mono font-bold text-on-surface">
                              Rp {segment.value.toLocaleString('id-ID')}
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-container">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${revenueChartTotal ? (segment.value / revenueChartTotal) * 100 : 0}%`,
                                backgroundColor: segment.color,
                              }}
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-outline-variant bg-white p-5">
                <h3 className="text-sm font-extrabold text-on-surface">Status Booking</h3>
                <p className="text-[11px] text-on-surface-variant">Berdasarkan tanggal terpilih</p>
                <div className="mt-4 space-y-3">
                  {[
                    { key: 'PAID', label: 'Lunas', color: 'bg-secondary', value: bookingStatusCounts.PAID },
                    { key: 'PENDING', label: 'Menunggu', color: 'bg-tertiary', value: bookingStatusCounts.PENDING },
                    { key: 'CANCELLED', label: 'Dibatalkan', color: 'bg-slate-400', value: bookingStatusCounts.CANCELLED },
                  ].map((status) => {
                    const total = Math.max(adminBookings.length, 1);
                    return (
                      <div key={status.key}>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-on-surface">{status.label}</span>
                          <span className="font-mono font-bold text-on-surface">{status.value}</span>
                        </div>
                        <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-container">
                          <div
                            className={`h-full rounded-full ${status.color}`}
                            style={{ width: `${(status.value / total) * 100}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-5 rounded-xl bg-surface-container p-3 text-[11px] text-on-surface-variant">
                  Total booking: <strong className="text-on-surface">{adminBookings.length}</strong> · Transaksi:{' '}
                  <strong className="text-on-surface">{recentTransactions.length}</strong> · Pengeluaran:{' '}
                  <strong className="text-on-surface">{expenses.length}</strong>
                </div>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              {[
                { label: 'Lapangan A', booked: bookedA, total: totalSlotsA, pct: occupancyA, tone: 'bg-secondary' },
                { label: 'Lapangan B', booked: bookedB, total: totalSlotsB, pct: occupancyB, tone: 'bg-primary' },
              ].map((field) => (
                <div key={field.label} className="rounded-2xl border border-outline-variant bg-white p-5">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-sm font-extrabold text-on-surface">{field.label}</h3>
                    <span className="rounded-full bg-surface-container px-2.5 py-1 text-[11px] font-bold text-on-surface-variant">
                      {field.booked} / {field.total} slot
                    </span>
                  </div>
                  <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-surface-container">
                    <div className={`h-full rounded-full ${field.tone}`} style={{ width: `${field.pct}%` }} />
                  </div>
                  <p className="mt-2 text-xs text-on-surface-variant">{field.pct}% terisi pada tanggal terpilih.</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 1: ADVANCED CALENDAR WITH COLOR CODING */}
        {activeTab === 'CALENDAR' && (
          <div className="space-y-4">
            {/* Toolbar jadwal: navigasi hari + filter lapangan */}
            <div className="rounded-2xl border border-outline-variant bg-white p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold tracking-tight text-on-surface">Jadwal Lapangan</h2>
                  <p className="mt-0.5 text-xs text-on-surface-variant">
                    {new Date(`${selectedDate}T00:00:00.000Z`).toLocaleDateString('id-ID', {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                      timeZone: 'UTC',
                    })}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 rounded-lg border border-outline-variant p-1">
                    <button
                      type="button"
                      onClick={() => shiftSelectedDate(-1)}
                      aria-label="Hari sebelumnya"
                      className="rounded-md p-1.5 text-on-surface-variant transition hover:bg-surface-container hover:text-on-surface focus:outline-none focus:ring-2 focus:ring-secondary/30"
                    >
                      <span className="material-symbols-outlined text-[18px]">chevron_left</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedDate(todayISO())}
                      className="rounded-md px-2.5 py-1.5 text-[11px] font-bold text-on-surface transition hover:bg-surface-container"
                    >
                      Hari ini
                    </button>
                    <button
                      type="button"
                      onClick={() => shiftSelectedDate(1)}
                      aria-label="Hari berikutnya"
                      className="rounded-md p-1.5 text-on-surface-variant transition hover:bg-surface-container hover:text-on-surface focus:outline-none focus:ring-2 focus:ring-secondary/30"
                    >
                      <span className="material-symbols-outlined text-[18px]">chevron_right</span>
                    </button>
                  </div>
                  <div role="group" aria-label="Filter lapangan" className="flex items-center gap-1 rounded-lg bg-surface-container p-1">
                    {([
                      { key: 'ALL', label: 'Semua' },
                      { key: 'A', label: 'Lapangan A' },
                      { key: 'B', label: 'Lapangan B' },
                    ] as const).map((f) => (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => setCalendarField(f.key)}
                        aria-pressed={calendarField === f.key}
                        className={`rounded-md px-2.5 py-1.5 text-[11px] font-bold transition ${
                          calendarField === f.key
                            ? 'bg-white text-secondary shadow-sm ring-1 ring-outline-variant'
                            : 'text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <div role="group" aria-label="Aksi klik slot" className="flex items-center gap-1 rounded-lg border border-outline-variant bg-white p-1">
                    {([
                      { key: 'BOOK', label: 'Booking manual', icon: 'add_circle' },
                      { key: 'BLOCK', label: 'Blokir slot', icon: 'block' },
                    ] as const).map((action) => (
                      <button
                        key={action.key}
                        type="button"
                        onClick={() => setCalendarAction(action.key)}
                        aria-pressed={calendarAction === action.key}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[11px] font-bold transition ${
                          calendarAction === action.key
                            ? 'bg-secondary text-on-secondary shadow-sm'
                            : 'text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[14px]">{action.icon}</span>
                        {action.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1 rounded-lg bg-[#F3F7F4] p-1">
                    <span className="px-2 text-[10px] font-bold text-on-surface-variant">{selectedCalendarSlots.length} dipilih</span>
                    <button type="button" onClick={() => void applySelectedSlotAction('BLOCK')} className="rounded-md bg-amber-100 px-2 py-1.5 text-[10px] font-bold text-amber-900">Blokir</button>
                    <button type="button" onClick={() => void applySelectedSlotAction('UNBLOCK')} className="rounded-md bg-white px-2 py-1.5 text-[10px] font-bold text-on-surface">Buka</button>
                    <button type="button" onClick={clearSelectedCalendarSlots} className="rounded-md px-2 py-1.5 text-[10px] font-bold text-on-surface-variant">Reset</button>
                  </div>
                </div>
              </div>
            </div>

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
                  <span>Hitam = Libur / Tidak Ada Kegiatan Sehari Penuh</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded bg-amber-200 border border-amber-400"></span>
                  <span>Amber = Blokir Manual Jam Ganjil</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded bg-orange-200 border border-orange-400"></span>
                  <span>Oranye = Blokir Manual Jam Genap</span>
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
                *Mode {calendarAction === 'BOOK' ? 'Booking manual' : 'Blokir slot'} aktif. Klik slot BOOKED untuk melihat dan mengubah jadwal booking. Hitam otomatis untuk hari libur atau lapangan tutup sehari penuh.
              </div>
            </div>

            {/* Dual Pitch Grid */}
            <div className={`grid grid-cols-1 gap-6 ${visibleFields.length > 1 ? 'lg:grid-cols-2' : ''}`}>
              
              {/* LAPANGAN A */}
              {visibleFields.includes('A') && (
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
                <div className="flex items-center justify-between gap-2 rounded-xl bg-white p-2 text-[11px]"><span className="text-on-surface-variant">Pilih seluruh slot yang bukan booking untuk aksi massal.</span><button type="button" onClick={() => selectAllAvailableSlots('A')} className="shrink-0 rounded-lg border border-outline-variant px-2.5 py-1.5 font-bold text-secondary">Pilih Semua</button></div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {slotsFieldA.map((slot) => {
                    const colorData = determineSlotColor(slot.status, slot.hour, fieldAClosedAllDay);
                    return (
                      <button
                        key={slot.hour}
                        onClick={() => handleCalendarSlotClick('A', slot)}
                        className={`p-3 rounded-xl flex flex-col justify-between h-24 text-left transition-transform active:scale-95 ${colorData.bgClass}`}
                        title={slot.status === 'BOOKED' ? `Booked oleh: ${slot.bookedBy}. Klik untuk ubah jadwal.` : calendarAction === 'BOOK' ? 'Klik untuk booking manual' : 'Klik untuk blokir atau buka slot'}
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
              )}

              {/* LAPANGAN B */}
              {visibleFields.includes('B') && (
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
                <div className="flex items-center justify-between gap-2 rounded-xl bg-white p-2 text-[11px]"><span className="text-on-surface-variant">Pilih seluruh slot yang bukan booking untuk aksi massal.</span><button type="button" onClick={() => selectAllAvailableSlots('B')} className="shrink-0 rounded-lg border border-outline-variant px-2.5 py-1.5 font-bold text-secondary">Pilih Semua</button></div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {slotsFieldB.map((slot) => {
                    const colorData = determineSlotColor(slot.status, slot.hour, fieldBClosedAllDay);
                    return (
                      <button
                        key={slot.hour}
                        onClick={() => handleCalendarSlotClick('B', slot)}
                        className={`p-3 rounded-xl flex flex-col justify-between h-24 text-left transition-transform active:scale-95 ${colorData.bgClass}`}
                        title={slot.status === 'BOOKED' ? `Booked oleh: ${slot.bookedBy}. Klik untuk ubah jadwal.` : calendarAction === 'BOOK' ? 'Klik untuk booking manual' : 'Klik untuk blokir atau buka slot'}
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
              )}

            </div>

            {manualBookingOpen && (
              <form
                onSubmit={handleManualBooking}
                className="rounded-2xl border border-secondary/30 bg-secondary-container/20 p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-on-surface">Booking Manual</h3>
                    <p className="mt-0.5 text-[11px] text-on-surface-variant">
                      Slot akan langsung terkunci sesuai rentang jam. Pembayaran bisa dikonfirmasi setelah uang diterima.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setManualBookingOpen(false)}
                    className="rounded-lg border border-outline-variant bg-white px-3 py-1.5 text-[11px] font-bold text-on-surface"
                  >
                    Tutup
                  </button>
                </div>
                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="text-[10px] font-semibold text-on-surface-variant">
                    Lapangan
                    <select
                      value={manualBooking.field}
                      onChange={(e) => setManualBooking((p) => ({ ...p, field: e.target.value as 'A' | 'B' }))}
                      className="mt-1 block w-full rounded-lg border border-outline-variant bg-white px-2.5 py-2 text-xs text-on-surface"
                    >
                      <option value="A">Lapangan A</option>
                      <option value="B">Lapangan B</option>
                    </select>
                  </label>
                  <label className="text-[10px] font-semibold text-on-surface-variant">
                    Tanggal
                    <input
                      type="date"
                      value={manualBooking.date}
                      onChange={(e) => setManualBooking((p) => ({ ...p, date: e.target.value }))}
                      className="mt-1 block w-full rounded-lg border border-outline-variant bg-white px-2.5 py-2 text-xs text-on-surface"
                    />
                  </label>
                  <label className="text-[10px] font-semibold text-on-surface-variant">
                    Mulai
                    <select
                      value={manualBooking.startHour}
                      onChange={(e) => {
                        const startHour = Number(e.target.value);
                        setManualBooking((p) => ({
                          ...p,
                          startHour,
                          endHour: Math.max(Math.min(p.endHour, Math.min(startHour + 6, 24)), startHour + 1),
                        }));
                      }}
                      className="mt-1 block w-full rounded-lg border border-outline-variant bg-white px-2.5 py-2 text-xs text-on-surface"
                    >
                      {Array.from({ length: 18 }, (_, i) => i + 6).map((hour) => (
                        <option key={hour} value={hour}>{String(hour).padStart(2, '0')}:00</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-[10px] font-semibold text-on-surface-variant">
                    Selesai
                    <select
                      value={manualBooking.endHour}
                      onChange={(e) => setManualBooking((p) => ({ ...p, endHour: Number(e.target.value) }))}
                      className="mt-1 block w-full rounded-lg border border-outline-variant bg-white px-2.5 py-2 text-xs text-on-surface"
                    >
                      {Array.from({ length: Math.min(6, 24 - manualBooking.startHour) }, (_, i) => manualBooking.startHour + i + 1).map((hour) => (
                        <option key={hour} value={hour}>{String(hour).padStart(2, '0')}:00</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-[10px] font-semibold text-on-surface-variant sm:col-span-2">
                    Nama pelanggan / tim
                    <input
                      value={manualBooking.customerName}
                      onChange={(e) => setManualBooking((p) => ({ ...p, customerName: e.target.value }))}
                      placeholder="Nama pelanggan atau nama tim"
                      className="mt-1 block w-full rounded-lg border border-outline-variant bg-white px-2.5 py-2 text-xs text-on-surface"
                    />
                  </label>
                  <label className="text-[10px] font-semibold text-on-surface-variant">
                    Nomor WhatsApp
                    <input
                      value={manualBooking.customerPhone}
                      onChange={(e) => setManualBooking((p) => ({ ...p, customerPhone: e.target.value }))}
                      placeholder="08xxxxxxxxxx"
                      className="mt-1 block w-full rounded-lg border border-outline-variant bg-white px-2.5 py-2 text-xs text-on-surface"
                    />
                  </label>
                </div>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <p className="text-[11px] text-on-surface-variant">
                    Rentang dipilih: {String(manualBooking.startHour).padStart(2, '0')}:00–{String(manualBooking.endHour).padStart(2, '0')}:00.
                  </p>
                  <button type="submit" className="rounded-lg bg-secondary px-3 py-2 text-[11px] font-bold text-on-secondary">
                    Simpan & Kunci Slot
                  </button>
                </div>
              </form>
            )}

            {/* Tabel booking & aksi admin (konfirmasi manual / cancel / reschedule) */}
            <div className="overflow-hidden rounded-2xl border border-outline-variant bg-white">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-outline-variant p-4 sm:p-5">
                <div>
                  <h3 className="text-sm font-extrabold text-on-surface">Booking pada {selectedDate}</h3>
                  <p className="mt-0.5 text-[11px] text-on-surface-variant">
                    Konfirmasi pembayaran manual, batalkan, atau pindahkan jadwal. Pembatalan booking lunas
                    otomatis dicatat sebagai refund; pindah jam hanya bila totalnya sama.
                  </p>
                </div>
                <span className="rounded-full bg-surface-container px-2.5 py-1 text-[11px] font-bold text-on-surface-variant">
                  {filteredBookings.length} dari {adminBookings.length} booking
                </span>
              </div>

              {bookingNotice && (
                <p className="border-b border-outline-variant bg-surface-container/60 px-4 py-2 text-[11px] text-on-surface-variant sm:px-5">
                  {bookingNotice}
                </p>
              )}

              <div className="flex flex-wrap items-end gap-2 border-b border-outline-variant p-3 sm:px-5">
                <label className="min-w-[200px] flex-1 text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
                  Cari booking
                  <span className="mt-1 flex items-center gap-2 rounded-lg border border-outline-variant bg-white px-2.5 focus-within:border-secondary focus-within:ring-2 focus-within:ring-secondary/15">
                    <span className="material-symbols-outlined text-[16px] text-on-surface-variant">search</span>
                    <input
                      value={bookingSearch}
                      onChange={(e) => {
                        setBookingSearch(e.target.value);
                        setBookingPage(1);
                      }}
                      placeholder="Kode, nama, atau telepon"
                      className="min-w-0 flex-1 bg-transparent py-2 text-xs text-on-surface outline-none"
                    />
                  </span>
                </label>
                <label className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
                  Status booking
                  <select
                    value={bookingStatusFilter}
                    onChange={(e) => {
                      setBookingStatusFilter(e.target.value);
                      setBookingPage(1);
                    }}
                    className="mt-1 block rounded-lg border border-outline-variant bg-white px-2.5 py-2 text-xs text-on-surface outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/15"
                  >
                    <option value="ALL">Semua</option>
                    {Object.entries(BOOKING_STATUS_LABEL).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
                  Status pembayaran
                  <select
                    value={bookingPaymentFilter}
                    onChange={(e) => {
                      setBookingPaymentFilter(e.target.value);
                      setBookingPage(1);
                    }}
                    className="mt-1 block rounded-lg border border-outline-variant bg-white px-2.5 py-2 text-xs text-on-surface outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/15"
                  >
                    <option value="ALL">Semua</option>
                    <option value="PAID">Lunas</option>
                    <option value="PENDING">Belum dibayar</option>
                    <option value="FAILED">Gagal</option>
                    <option value="EXPIRED">Kedaluwarsa</option>
                    <option value="NONE">Belum ada tagihan</option>
                  </select>
                </label>
              </div>

              {filteredBookings.length === 0 ? (
                <div className="px-5 py-10 text-center">
                  <span className="material-symbols-outlined text-[28px] text-on-surface-variant">event_busy</span>
                  <p className="mt-2 text-sm font-semibold text-on-surface">
                    {adminBookings.length === 0
                      ? 'Belum ada booking pada tanggal ini.'
                      : 'Tidak ada booking yang cocok dengan filter.'}
                  </p>
                  <p className="mt-1 text-xs text-on-surface-variant">
                    {adminBookings.length === 0
                      ? 'Pilih tanggal lain atau tunggu booking masuk.'
                      : 'Ubah kata kunci atau status untuk melihat booking lainnya.'}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[980px] text-left text-xs">
                    <thead className="border-b border-outline-variant bg-surface-container text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">
                      <tr>
                        <th className="px-4 py-3">Kode / Lapangan</th>
                        <th className="px-4 py-3">Jadwal</th>
                        <th className="px-4 py-3">Pelanggan</th>
                        <th className="px-4 py-3">Status booking</th>
                        <th className="px-4 py-3">Pembayaran</th>
                        <th className="px-4 py-3 text-right">Nominal</th>
                        <th className="px-4 py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant">
                      {pagedBookings.map((b) => (
                        <React.Fragment key={b.id}>
                          <tr id={`booking-${b.id}`} className="align-top transition hover:bg-surface-container/40">
                            <td className="px-4 py-3">
                              <span className="font-mono text-[11px] font-bold text-on-surface">
                                {b.bookingCode}
                              </span>
                              <span className="mt-1 block text-[11px] text-on-surface-variant">
                                {b.fieldName}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-on-surface">
                              {String(b.startHour).padStart(2, '0')}:00–
                              {String(b.endHour).padStart(2, '0')}:00
                              <span className="mt-1 block text-[11px] text-on-surface-variant">
                                {b.date}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <span className="font-semibold text-on-surface">{b.customerName}</span>
                              <span className="mt-1 block text-[11px] text-on-surface-variant">
                                {b.customerPhone}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex rounded-full px-2 py-1 text-[10px] font-bold ${bookingStatusClass(b.status)}`}
                              >
                                {BOOKING_STATUS_LABEL[b.status] ?? b.status}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex rounded-full px-2 py-1 text-[10px] font-bold ${paymentStatusClass(b.paymentStatus)}`}
                              >
                                {b.paymentStatus
                                  ? PAYMENT_STATUS_LABEL[b.paymentStatus] ?? b.paymentStatus
                                  : 'Belum ada tagihan'}
                              </span>
                              {b.paymentStatus === 'PAID' && (
                                <span className="mt-1 block text-[10px] text-on-surface-variant">
                                  {b.paymentMethod ?? '-'}
                                  {b.confirmedBy ? ` · ${b.confirmedBy}` : ''}
                                </span>
                              )}
                              {b.proofUrl && (
                                <a
                                  href={b.proofUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="mt-1 inline-block text-[10px] font-bold text-secondary underline"
                                >
                                  Lihat bukti
                                </a>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-bold text-on-surface">
                              Rp {b.totalAmount.toLocaleString('id-ID')}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap justify-end gap-1.5">
                                {b.status === 'PENDING' && (
                                  <button
                                    onClick={() => {
                                      const next = paymentConfirmId === b.id ? null : b.id;
                                      setPaymentConfirmId(next);
                                      setManualPayment({ method: 'TRANSFER', note: '', proof: null });
                                      if (next) void loadInstallments(b.bookingCode);
                                    }}
                                    className="rounded-lg bg-secondary px-2.5 py-1.5 text-[11px] font-bold text-on-secondary transition hover:opacity-90"
                                  >
                                    {installmentInfo[b.bookingCode]?.verifiedAmount
                                      ? 'Verifikasi Pelunasan'
                                      : 'Verifikasi DP'}
                                  </button>
                                )}
                                {b.status !== 'CANCELLED' && (
                                  <button
                                    onClick={() => {
                                      setRescheduleId(rescheduleId === b.id ? null : b.id);
                                      setRescheduleForm({
                                        date: b.date,
                                        startHour: b.startHour,
                                        endHour: b.endHour,
                                      });
                                    }}
                                    className="rounded-lg border border-outline-variant bg-white px-2.5 py-1.5 text-[11px] font-bold text-on-surface transition hover:bg-surface-container"
                                  >
                                    Pindah Jam
                                  </button>
                                )}
                                {b.status !== 'CANCELLED' && (
                                  <button
                                    onClick={() => handleCancelBooking(b)}
                                    className="rounded-lg bg-error-container px-2.5 py-1.5 text-[11px] font-bold text-on-error-container transition hover:opacity-90"
                                  >
                                    Batalkan
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>

                          {(paymentConfirmId === b.id || rescheduleId === b.id) && (
                            <tr>
                              <td colSpan={7} className="bg-surface-container/30 px-4 py-3">
                                {paymentConfirmId === b.id && (
                                  <form
                                    onSubmit={(e) => handleConfirmManualPayment(e, b)}
                                    className="grid grid-cols-1 gap-2 sm:grid-cols-4"
                                  >
                                    <div className="rounded-lg border border-outline-variant/20 bg-white p-3 sm:col-span-4">
                                      <p className="text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">
                                        Rincian pembayaran
                                      </p>
                                      {installmentInfo[b.bookingCode] ? (
                                        <div className="mt-2 flex flex-wrap items-center gap-2">
                                          {installmentInfo[b.bookingCode].installments.map((item) => (
                                            <span key={item.id} className="inline-flex items-center gap-1">
                                              <span
                                                className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                                                  item.status === 'VERIFIED'
                                                    ? 'bg-secondary-container text-on-secondary-container'
                                                    : item.status === 'REJECTED' || item.status === 'VOID'
                                                      ? 'bg-error-container text-on-error-container'
                                                      : 'bg-tertiary-container text-on-tertiary-container'
                                                }`}
                                              >
                                                {item.kind === 'DP' ? 'DP' : 'Pelunasan'} Rp{' '}
                                                {item.amount.toLocaleString('id-ID')} · {item.status}
                                              </span>
                                              {item.status === 'VERIFIED' && (
                                                <button
                                                  type="button"
                                                  onClick={() => handleVoidInstallment(b, item)}
                                                  className="rounded p-0.5 text-on-surface-variant hover:text-error"
                                                  title="Batalkan pembayaran (reversal)"
                                                >
                                                  <span className="material-symbols-outlined text-[14px]">
                                                    undo
                                                  </span>
                                                </button>
                                              )}
                                            </span>
                                          ))}
                                          <span className="text-[10px] text-on-surface-variant">
                                            Terverifikasi Rp{' '}
                                            {installmentInfo[b.bookingCode].verifiedAmount.toLocaleString('id-ID')} ·
                                            Sisa Rp{' '}
                                            {installmentInfo[b.bookingCode].remainingAmount.toLocaleString('id-ID')}
                                          </span>
                                        </div>
                                      ) : (
                                        <p className="mt-1 text-[10px] text-on-surface-variant">
                                          Memuat rincian DP/pelunasan…
                                        </p>
                                      )}
                                    </div>
                                    <label className="text-[10px] font-semibold text-on-surface-variant">
                                      Tahap diverifikasi
                                      <select
                                        value={paymentStage}
                                        onChange={(e) =>
                                          setPaymentStage(e.target.value === 'SETTLEMENT' ? 'SETTLEMENT' : 'DP')
                                        }
                                        className="mt-0.5 block w-full rounded-lg border border-outline-variant bg-white px-2 py-1.5 text-xs text-on-surface"
                                      >
                                        <option value="DP">DP (min. Rp300.000)</option>
                                        <option value="SETTLEMENT">Pelunasan</option>
                                      </select>
                                    </label>
                                    <label className="text-[10px] font-semibold text-on-surface-variant">
                                      Metode
                                      <select
                                        value={manualPayment.method}
                                        onChange={(e) =>
                                          setManualPayment((p) => ({ ...p, method: e.target.value }))
                                        }
                                        className="mt-0.5 block w-full rounded-lg border border-outline-variant bg-white px-2 py-1.5 text-xs text-on-surface"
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
                                          setManualPayment((p) => ({
                                            ...p,
                                            proof: e.target.files?.[0] ?? null,
                                          }))
                                        }
                                        className="mt-0.5 block w-full text-[10px] text-on-surface-variant"
                                      />
                                    </label>
                                    <label className="text-[10px] font-semibold text-on-surface-variant sm:col-span-2">
                                      Catatan verifikasi (opsional)
                                      <input
                                        value={manualPayment.note}
                                        onChange={(e) =>
                                          setManualPayment((p) => ({ ...p, note: e.target.value }))
                                        }
                                        placeholder="Contoh: Transfer sudah cocok mutasi"
                                        className="mt-0.5 block w-full rounded-lg border border-outline-variant bg-white px-2 py-1.5 text-xs text-on-surface"
                                      />
                                    </label>
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] sm:col-span-4">
                                      <span className="text-on-surface-variant">
                                        {(() => {
                                          const info = installmentInfo[b.bookingCode];
                                          const stage = info?.installments.find(
                                            (item) => item.kind === paymentStage
                                          );
                                          const amount = stage?.amount ?? b.totalAmount;
                                          return `Verifikasi ${
                                            paymentStage === 'DP' ? 'DP' : 'pelunasan'
                                          } Rp ${amount.toLocaleString('id-ID')} untuk ${b.bookingCode}. Ledger Kas Lapangan bertambah setelah diverifikasi.`;
                                        })()}
                                      </span>
                                      <span className="flex gap-2">
                                        <button
                                          type="button"
                                          onClick={() => setPaymentConfirmId(null)}
                                          className="rounded-lg border border-outline-variant bg-white px-3 py-1.5 font-bold text-on-surface"
                                        >
                                          Batal
                                        </button>
                                        <button
                                          type="submit"
                                          className="rounded-lg bg-secondary px-3 py-1.5 font-bold text-on-secondary"
                                        >
                                          {paymentStage === 'DP' ? 'Verifikasi DP' : 'Verifikasi Pelunasan'}
                                        </button>
                                      </span>
                                    </div>
                                  </form>
                                )}

                                {rescheduleId === b.id && (
                                  <form
                                    onSubmit={(e) => handleRescheduleBooking(e, b)}
                                    className="flex flex-wrap items-end gap-2"
                                  >
                                    <label className="text-[10px] font-semibold text-on-surface-variant">
                                      Tanggal
                                      <input
                                        type="date"
                                        value={rescheduleForm.date}
                                        onChange={(e) =>
                                          setRescheduleForm((p) => ({ ...p, date: e.target.value }))
                                        }
                                        className="mt-0.5 block rounded-lg border border-outline-variant bg-white px-2 py-1.5 text-xs text-on-surface"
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
                                        className="mt-0.5 block rounded-lg border border-outline-variant bg-white px-2 py-1.5 text-xs text-on-surface"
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
                                          setRescheduleForm((p) => ({
                                            ...p,
                                            endHour: Number(e.target.value),
                                          }))
                                        }
                                        className="mt-0.5 block rounded-lg border border-outline-variant bg-white px-2 py-1.5 text-xs text-on-surface"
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
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {filteredBookings.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant px-4 py-3 sm:px-5">
                  <p className="text-[11px] text-on-surface-variant">
                    Menampilkan {(safeBookingPage - 1) * BOOKINGS_PER_PAGE + 1}–
                    {Math.min(safeBookingPage * BOOKINGS_PER_PAGE, filteredBookings.length)} dari{' '}
                    {filteredBookings.length} booking
                  </p>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={safeBookingPage <= 1}
                      onClick={() => setBookingPage(safeBookingPage - 1)}
                      aria-label="Halaman booking sebelumnya"
                      className="rounded-lg border border-outline-variant p-1.5 text-on-surface-variant transition hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <span className="material-symbols-outlined text-[18px]">chevron_left</span>
                    </button>
                    <span className="px-2 text-[11px] font-bold text-on-surface">
                      Halaman {safeBookingPage} / {bookingPageCount}
                    </span>
                    <button
                      type="button"
                      disabled={safeBookingPage >= bookingPageCount}
                      onClick={() => setBookingPage(safeBookingPage + 1)}
                      aria-label="Halaman booking berikutnya"
                      className="rounded-lg border border-outline-variant p-1.5 text-on-surface-variant transition hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <span className="material-symbols-outlined text-[18px]">chevron_right</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: FINANCIAL ANALYTICS & GOOGLE SHEETS RECONCILIATION */}
        {activeTab === 'FINANCE' && (
          <div className="space-y-6 rounded-2xl border border-outline-variant/20 bg-surface-container-low p-4 sm:p-6">
            <details className="group rounded-xl border border-outline-variant/20 bg-white">
              <summary className="flex cursor-pointer list-none flex-col gap-1 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h2 className="font-bold text-lg text-on-surface">
                    Rekap Transaksi &amp; Sinkronisasi
                  </h2>
                  <p className="text-xs text-on-surface-variant">
                    Buka untuk mengatur Google Sheets, ekspor laporan, dan sinkronisasi.
                  </p>
                </div>
                <span className="material-symbols-outlined text-on-surface-variant transition-transform group-open:rotate-180">
                  expand_more
                </span>
              </summary>

              <div className="border-t border-outline-variant/20 p-4">
                <div className="flex w-full flex-wrap items-center gap-2">
                  <button
                    onClick={() => handleToggleService('sheets')}
                    disabled={serviceBusy !== null}
                    aria-pressed={Boolean(serviceSettings?.sheetsSyncEnabled)}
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
                    className={`flex min-w-0 max-w-full items-center gap-1.5 rounded-lg bg-surface-container px-3 py-1.5 text-[11px] font-medium ${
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
                          ? `Sinkronisasi Sheets AKTIF · ${syncInfo.stats.total - syncInfo.stats.failed}/${syncInfo.stats.total} sukses`
                          : syncInfo.configured.sheets
                            ? 'Sinkronisasi Sheets NONAKTIF'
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
                   <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-surface-container">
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
                  <button
                    type="button"
                    onClick={handleResetFinance}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-error/30 bg-white px-3 py-1.5 text-xs font-bold text-error transition hover:bg-error-container"
                    title="Hapus data keuangan manual/eksternal setelah konfirmasi ketik ulang"
                  >
                    <span className="material-symbols-outlined text-[16px]">delete</span>
                    Reset Data Keuangan
                  </button>
                </div>
                {syncNotice && (
                  <p className="mt-3 rounded-lg bg-surface-container p-2.5 text-xs text-on-surface-variant">
                    {syncNotice}
                  </p>
                )}
              </div>
            </details>

            <FinanceOpsPanel selectedDate={selectedDate} />

            {/* Ringkasan arus kas (ledger) */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-on-surface">Ringkasan Arus Kas</h3>
              <div className="flex flex-wrap items-center gap-1 rounded-xl bg-surface-container p-1">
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

            {/* Dua buku kas terpisah */}
            <div className="grid gap-3 sm:grid-cols-2">
              {(cashLedgers.length
                ? cashLedgers
                : [
                    { ledgerId: 'KAS_PARKIR' as const, name: 'Kas Parkir', sheetTab: 'Kas Parkir', income: 0, expense: 0, net: 0, transactions: 0 },
                    { ledgerId: 'KAS_LAPANGAN' as const, name: 'Kas Lapangan', sheetTab: 'Kas Lapangan', income: 0, expense: 0, net: 0, transactions: 0 },
                  ]
              ).map((ledger) => (
                <div
                  key={ledger.ledgerId}
                  className="rounded-xl border border-outline-variant/20 bg-white p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-on-surface">{ledger.name}</p>
                      <p className="text-[10px] text-on-surface-variant">
                        Tab Sheets: {ledger.sheetTab} · {ledger.transactions} transaksi
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        ledger.ledgerId === 'KAS_PARKIR'
                          ? 'bg-tertiary-container text-on-tertiary-container'
                          : 'bg-secondary-container text-on-secondary-container'
                      }`}
                    >
                      {ledger.ledgerId === 'KAS_PARKIR' ? 'Parkir' : 'Lapangan'}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-on-surface-variant">Masuk</p>
                      <p className="text-sm font-bold text-secondary">Rp {ledger.income.toLocaleString('id-ID')}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-on-surface-variant">Keluar</p>
                      <p className="text-sm font-bold text-error">Rp {ledger.expense.toLocaleString('id-ID')}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-on-surface-variant">Saldo</p>
                      <p className={`text-sm font-bold ${ledger.net >= 0 ? 'text-on-surface' : 'text-error'}`}>
                        Rp {ledger.net.toLocaleString('id-ID')}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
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

              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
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
                    expenses.map((ex) =>
                      editingExpenseId === ex.id ? (
                        <tr key={ex.id} className="bg-surface-container/40">
                          <td colSpan={6} className="px-4 py-3">
                            <form
                              onSubmit={(e) => handleUpdateExpense(e, ex.id)}
                              className="grid gap-2 sm:grid-cols-5"
                            >
                              <select
                                value={editExpense.kategori}
                                onChange={(e) =>
                                  setEditExpense((p) => ({ ...p, kategori: e.target.value }))
                                }
                                className="rounded-lg border border-outline-variant/30 bg-white px-2 py-1.5 text-xs text-on-surface"
                              >
                                {['OPERASIONAL', 'GAJI', 'LISTRIK', 'PERAWATAN', 'LAINNYA'].map((c) => (
                                  <option key={c} value={c}>
                                    {c}
                                  </option>
                                ))}
                              </select>
                              <input
                                value={editExpense.deskripsi}
                                onChange={(e) =>
                                  setEditExpense((p) => ({ ...p, deskripsi: e.target.value }))
                                }
                                className="rounded-lg border border-outline-variant/30 bg-white px-2 py-1.5 text-xs text-on-surface sm:col-span-2"
                                placeholder="Deskripsi"
                              />
                              <input
                                value={editExpense.nominal}
                                onChange={(e) =>
                                  setEditExpense((p) => ({
                                    ...p,
                                    nominal: e.target.value.replace(/[^\d]/g, ''),
                                  }))
                                }
                                inputMode="numeric"
                                className="rounded-lg border border-outline-variant/30 bg-white px-2 py-1.5 text-xs text-on-surface"
                                placeholder="Nominal"
                              />
                              <div className="flex items-center gap-1">
                                <select
                                  value={editExpense.metode}
                                  onChange={(e) =>
                                    setEditExpense((p) => ({ ...p, metode: e.target.value }))
                                  }
                                  className="min-w-0 flex-1 rounded-lg border border-outline-variant/30 bg-white px-2 py-1.5 text-xs text-on-surface"
                                >
                                  {['TUNAI', 'TRANSFER', 'QRIS'].map((m) => (
                                    <option key={m} value={m}>
                                      {m}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="submit"
                                  className="rounded-lg bg-secondary px-2 py-1.5 text-[11px] font-bold text-on-secondary"
                                >
                                  Simpan
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingExpenseId(null)}
                                  className="rounded-lg border border-outline-variant bg-white px-2 py-1.5 text-[11px] font-bold text-on-surface"
                                >
                                  Batal
                                </button>
                              </div>
                            </form>
                          </td>
                        </tr>
                      ) : (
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
                            onClick={() => {
                              setEditingExpenseId(ex.id);
                              setEditExpense({
                                kategori: ex.kategori,
                                deskripsi: ex.deskripsi,
                                nominal: String(ex.nominal),
                                metode: ex.metode,
                              });
                            }}
                            className="rounded p-1 text-on-surface-variant hover:text-secondary"
                            title="Koreksi pengeluaran"
                          >
                            <span className="material-symbols-outlined text-[16px]">edit</span>
                          </button>
                          <button
                            onClick={() => handleDeleteExpense(ex.id)}
                            className="rounded p-1 text-on-surface-variant hover:text-error"
                            title="Hapus pengeluaran"
                          >
                            <span className="material-symbols-outlined text-[16px]">delete</span>
                          </button>
                        </td>
                      </tr>
                      )
                    )
                  )}
                </tbody>
              </table>
            </div>

            {/* Grafik ringkas arus kas (hanya jika ada data) */}
            {(recentTransactions.length > 0 || expenses.length > 0) && (
              <div className="rounded-xl border border-outline-variant p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-on-surface">Perbandingan Arus Kas</h3>
                  <span className="text-[11px] text-on-surface-variant">{selectedDate}</span>
                </div>
                <div className="mt-4 space-y-3">
                  <div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-on-surface">Pendapatan</span>
                      <span className="font-mono font-bold text-secondary">
                        Rp {txRevenue.toLocaleString('id-ID')}
                      </span>
                    </div>
                    <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-surface-container">
                      <div
                        className="h-full rounded-full bg-secondary transition-all duration-200"
                        style={{ width: `${Math.round((txRevenue / txChartTotal) * 100)}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-on-surface">Pengeluaran</span>
                      <span className="font-mono font-bold text-error">
                        Rp {txExpense.toLocaleString('id-ID')}
                      </span>
                    </div>
                    <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-surface-container">
                      <div
                        className="h-full rounded-full bg-error transition-all duration-200"
                        style={{ width: `${Math.round((txExpense / txChartTotal) * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
                <p className="mt-3 text-[10px] text-on-surface-variant">
                  Berdasarkan transaksi tercatat dan pengeluaran pada tanggal terpilih.
                </p>
              </div>
            )}

            {/* Tabel transaksi */}
            <div className="overflow-hidden rounded-xl border border-outline-variant">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-outline-variant p-3 sm:p-4">
                <div>
                  <h3 className="text-sm font-bold text-on-surface">Transaksi Tercatat</h3>
                  <p className="text-[11px] text-on-surface-variant">
                    {filteredTransactions.length} dari {recentTransactions.length} transaksi pada tanggal ini
                  </p>
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="min-w-[180px] text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
                    Cari transaksi
                    <span className="mt-1 flex items-center gap-2 rounded-lg border border-outline-variant bg-white px-2.5 focus-within:border-secondary focus-within:ring-2 focus-within:ring-secondary/15">
                      <span className="material-symbols-outlined text-[16px] text-on-surface-variant">search</span>
                      <input
                        value={txSearch}
                        onChange={(e) => {
                          setTxSearch(e.target.value);
                          setTxPage(1);
                        }}
                        placeholder="Deskripsi, sumber, metode"
                        className="min-w-0 flex-1 bg-transparent py-2 text-xs text-on-surface outline-none"
                      />
                    </span>
                  </label>
                  <label className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
                    Kategori
                    <select
                      value={txCategory}
                      onChange={(e) => {
                        setTxCategory(e.target.value);
                        setTxPage(1);
                      }}
                      className="mt-1 block rounded-lg border border-outline-variant bg-white px-2.5 py-2 text-xs text-on-surface outline-none focus:border-secondary"
                    >
                      <option value="ALL">Semua</option>
                      {txCategories.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
                    Buku Kas
                    <select
                      value={txLedger}
                      onChange={(e) => {
                        setTxLedger(e.target.value as 'ALL' | 'KAS_PARKIR' | 'KAS_LAPANGAN');
                        setTxPage(1);
                      }}
                      className="mt-1 block rounded-lg border border-outline-variant bg-white px-2.5 py-2 text-xs text-on-surface outline-none focus:border-secondary"
                    >
                      <option value="ALL">Semua</option>
                      <option value="KAS_PARKIR">Kas Parkir</option>
                      <option value="KAS_LAPANGAN">Kas Lapangan</option>
                    </select>
                  </label>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] text-left text-xs">
                  <thead className="border-b border-outline-variant bg-surface-container text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">
                    <tr>
                      <th className="px-4 py-3">Tanggal</th>
                      <th className="px-4 py-3">Kategori</th>
                      <th className="px-4 py-3">Deskripsi Transaksi</th>
                      <th className="px-4 py-3">Sumber</th>
                      <th className="px-4 py-3">Metode</th>
                      <th className="px-4 py-3 text-right">Nominal</th>
                      <th className="px-4 py-3">Sinkronisasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {filteredTransactions.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center">
                          <span className="material-symbols-outlined text-[24px] text-on-surface-variant">
                            receipt_long
                          </span>
                          <p className="mt-1 font-semibold text-on-surface">
                            {recentTransactions.length === 0
                              ? 'Belum ada transaksi pada tanggal ini.'
                              : 'Tidak ada transaksi yang cocok dengan filter.'}
                          </p>
                        </td>
                      </tr>
                    ) : (
                      pagedTransactions.map((tx, idx) => (
                        <tr key={`${tx.Tanggal}-${idx}`} className="transition hover:bg-surface-container/40">
                          <td className="px-4 py-3 text-on-surface">{tx.Tanggal}</td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                tx.Kategori === 'BOOKING_LAPANGAN'
                                  ? 'bg-primary-container text-on-primary-container'
                                  : 'bg-tertiary-container text-on-tertiary-container'
                              }`}
                            >
                              {tx.Kategori}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-medium text-on-surface">{tx.Deskripsi}</td>
                          <td className="px-4 py-3 text-on-surface-variant">{tx.Sumber}</td>
                          <td className="px-4 py-3 text-on-surface-variant">{tx.Metode}</td>
                          <td className="px-4 py-3 text-right font-mono font-bold text-secondary">
                            Rp {tx.Nominal.toLocaleString('id-ID')}
                          </td>
                          <td className="px-4 py-3">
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
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {filteredTransactions.length > TX_PER_PAGE && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant px-4 py-3">
                  <p className="text-[11px] text-on-surface-variant">
                    Menampilkan {(safeTxPage - 1) * TX_PER_PAGE + 1}–
                    {Math.min(safeTxPage * TX_PER_PAGE, filteredTransactions.length)} dari{' '}
                    {filteredTransactions.length}
                  </p>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={safeTxPage <= 1}
                      onClick={() => setTxPage(safeTxPage - 1)}
                      aria-label="Halaman transaksi sebelumnya"
                      className="rounded-lg border border-outline-variant p-1.5 text-on-surface-variant transition hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <span className="material-symbols-outlined text-[18px]">chevron_left</span>
                    </button>
                    <span className="px-2 text-[11px] font-bold text-on-surface">
                      Halaman {safeTxPage} / {txPageCount}
                    </span>
                    <button
                      type="button"
                      disabled={safeTxPage >= txPageCount}
                      onClick={() => setTxPage(safeTxPage + 1)}
                      aria-label="Halaman transaksi berikutnya"
                      className="rounded-lg border border-outline-variant p-1.5 text-on-surface-variant transition hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <span className="material-symbols-outlined text-[18px]">chevron_right</span>
                    </button>
                  </div>
                </div>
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

        {/* TAB 3: JADWAL SHIFT KARYAWAN */}
        {activeTab === 'HRIS' && <HrisPanel selectedDate={selectedDate} />}

        {activeTab === 'PAYROLL' && <PayrollPanel />}

        {activeTab === 'LANDING_CMS' && <LandingCmsPanel />}

        {/* TAB 4: WHATSAPP BOT */}
        {activeTab === 'WA_SIMULATOR' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-outline-variant bg-white p-4 sm:p-5">
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary-container text-secondary">
                    <span className="material-symbols-outlined">smart_toy</span>
                  </span>
                  <div>
                    <h2 className="text-base font-extrabold text-on-surface">WhatsApp Bot</h2>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-on-surface-variant">
                      <span
                        className={`inline-block h-2 w-2 rounded-full ${
                          waStatus?.connected ? 'bg-secondary' : 'bg-tertiary'
                        }`}
                      />
                      {waStatus?.connected ? 'Gateway terhubung' : 'Gateway belum terhubung'}
                      <span className="text-outline">·</span>
                      {waStatus?.provider ?? 'Provider belum tersedia'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleService('wa')}
                  disabled={serviceBusy !== null}
                  aria-pressed={Boolean(serviceSettings?.waBotEnabled)}
                  className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition disabled:opacity-50 ${
                    serviceSettings?.waBotEnabled
                      ? 'bg-secondary text-on-secondary hover:opacity-90'
                      : 'border border-outline-variant bg-white text-on-surface-variant hover:bg-surface-container'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {serviceSettings?.waBotEnabled ? 'toggle_on' : 'toggle_off'}
                  </span>
                  {serviceBusy === 'wa'
                    ? 'Menyimpan...'
                    : serviceSettings?.waBotEnabled
                      ? 'WA Bot Aktif'
                      : 'WA Bot Nonaktif'}
                </button>
              </div>

              {serviceNotice && (
                <p className="mt-3 rounded-lg bg-surface-container px-3 py-2 text-[11px] text-on-surface-variant">
                  {serviceNotice}
                </p>
              )}

              {!waStatus?.connected && (
                <div className="mt-3 rounded-xl border border-outline-variant p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] text-on-surface-variant">
                      Hubungkan gateway WhatsApp untuk mengaktifkan balasan otomatis.
                    </p>
                    <button
                      type="button"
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
                          : 'Tampilkan QR'}
                    </button>
                  </div>
                  {showGatewayQr && (
                    <div className="mt-2 space-y-2">
                      <div className="rounded-xl border border-outline-variant bg-white p-2">
                        <img
                          src={`/api/v1/admin/wa-gateway/qr?at=${qrNonce}`}
                          alt="QR pairing WhatsApp"
                          className="mx-auto h-52 w-52"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleRefreshQr}
                        disabled={qrBusy}
                        className="w-full rounded-lg bg-surface-container px-3 py-1.5 text-[11px] font-bold text-on-surface-variant transition hover:bg-surface-container-high disabled:opacity-50"
                      >
                        {qrBusy ? 'Membuat QR...' : 'Muat Ulang QR'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex h-[560px] flex-col overflow-hidden rounded-2xl border border-outline-variant bg-white">
              <div className="flex items-center justify-between border-b border-outline-variant bg-surface-container p-3.5">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary-container text-xs font-bold text-on-secondary-container">
                    KM7
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-on-surface">Simulator Percakapan</h3>
                    <p className="mt-0.5 flex items-center gap-1 text-[10px] text-secondary">
                      <span className="h-1.5 w-1.5 rounded-full bg-secondary" />
                      Database asli · balasan tidak dikirim ke WhatsApp
                    </p>
                  </div>
                </div>
                <span className="material-symbols-outlined text-[20px] text-on-surface-variant">
                  more_vert
                </span>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto bg-surface-container p-4">
                {waChatLogs.map((log, index) => (
                  <div
                    key={index}
                    className={`flex max-w-[85%] flex-col rounded-2xl p-3 text-xs leading-relaxed ${
                      log.sender === 'user'
                        ? 'ml-auto rounded-br-sm bg-primary-container text-on-primary-container'
                        : 'mr-auto rounded-bl-sm border border-outline-variant bg-white text-on-surface'
                    }`}
                  >
                    <p className="whitespace-pre-line">{log.text}</p>
                    <span className="mt-1 self-end font-mono text-[9px] opacity-70">{log.time}</span>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2 border-t border-outline-variant bg-surface-container p-3">
                <label className="sr-only" htmlFor="wa-simulator-input">
                  Pesan simulator WhatsApp
                </label>
                <input
                  id="wa-simulator-input"
                  type="text"
                  value={waChatInput}
                  onChange={(e) => setWaChatInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSendWaSim()}
                  placeholder="Ketik pesan untuk menguji bot..."
                  className="flex-1 rounded-xl border border-outline-variant bg-white px-3.5 py-2 text-xs text-on-surface outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/15"
                />
                <button
                  type="button"
                  onClick={handleSendWaSim}
                  aria-label="Kirim pesan simulator"
                  className="flex items-center justify-center rounded-xl bg-secondary p-2 text-on-secondary transition hover:opacity-90"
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
                <h2 className="font-bold text-lg text-on-surface">Kelola Ulasan</h2>
                <p className="text-xs text-on-surface-variant">
                  Ulasan yang ditambahkan admin langsung tampil di halaman publik{' '}
                  <span className="font-mono">/ulasan</span> tanpa perlu verifikasi.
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

            <form
              onSubmit={handleCreateReview}
              className="grid gap-2 rounded-xl border border-outline-variant/20 bg-white p-3 sm:grid-cols-6"
            >
              <input
                value={adminReviewForm.nama}
                onChange={(event) =>
                  setAdminReviewForm({ ...adminReviewForm, nama: event.target.value })
                }
                placeholder="Nama pelanggan"
                className="rounded-lg border border-outline-variant/30 bg-surface-container px-3 py-2 text-xs text-on-surface outline-none focus:border-secondary sm:col-span-2"
              />
              <select
                value={adminReviewForm.rating}
                onChange={(event) =>
                  setAdminReviewForm({ ...adminReviewForm, rating: Number(event.target.value) })
                }
                className="rounded-lg border border-outline-variant/30 bg-surface-container px-3 py-2 text-xs font-semibold text-on-surface outline-none focus:border-secondary"
              >
                {[5, 4, 3, 2, 1].map((rating) => (
                  <option key={rating} value={rating}>
                    {'★'.repeat(rating)} ({rating})
                  </option>
                ))}
              </select>
              <input
                value={adminReviewForm.komentar}
                onChange={(event) =>
                  setAdminReviewForm({ ...adminReviewForm, komentar: event.target.value })
                }
                placeholder="Isi ulasan (langsung tayang)"
                className="rounded-lg border border-outline-variant/30 bg-surface-container px-3 py-2 text-xs text-on-surface outline-none focus:border-secondary sm:col-span-2"
              />
              <button
                type="submit"
                className="rounded-lg bg-secondary px-3 py-2 text-xs font-bold text-on-secondary transition hover:opacity-90"
              >
                + Tambah Ulasan
              </button>
            </form>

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
              <a
                href="/api/v1/audit/export?format=csv&limit=5000"
                className="flex items-center gap-1.5 rounded-lg bg-tertiary-container px-3 py-1.5 text-xs font-bold text-on-tertiary-container hover:bg-tertiary hover:text-on-tertiary"
              >
                <span className="material-symbols-outlined text-[16px]">download</span>
                Ekspor CSV
              </a>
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
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/15">
                  {auditRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-on-surface-variant">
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
                        <td className="max-w-[360px] px-4 py-2.5 text-[11px] leading-relaxed text-on-surface-variant">
                          {auditSummary(a.metadata)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <SecurityPanel />
          </div>
        )}

        </main>
      </div>
    </div>
  );
}
