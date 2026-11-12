'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { signOut } from 'next-auth/react';
import type { TransactionExportRow } from '@/lib/types';
import AiPanel from './ai-panel';
import HrisPanel from './hris-panel';
import PayrollPanel from './payroll-panel';
import FinancePanel from './finance-panel';
import SecurityPanel from './security-panel';
import CmsVisualEditor from './cms-visual-editor';
import CmsNavigationEditor from './cms-navigation-editor';
import CmsRevisionHistory from './cms-revision-history';
import CmsMediaLibrary from './cms-media-library';
import LandingCmsPanel from './landing-cms-panel';
import CmsGlobalEditor from './cms-global-editor';
import AdminSidebar from './admin-sidebar';
import type { LedgerTrendPoint } from './revenue-trend-chart';
import DashboardTable from './dashboard-table';
import DashboardOverview from './dashboard-overview';
import CalendarPanel from './calendar-panel';
import { BOOKING_STATUS_LABEL, PAYMENT_STATUS_LABEL } from './dashboard-labels';
import type {
  AdminBookingRow,
  CashLedgerRow,
  ExpenseRow,
  FinanceSummary,
  HolidayRow,
  ServiceSettingsInfo,
  SlotData,
  SyncInfo,
} from './dashboard-types';
import { adminTabMeta, type AdminTab } from './admin-nav';
import { Badge, Button, Card, EmptyState, KpiCard, QuickAction, SectionHeader } from '@/components/ui';
import { cn } from '@/lib/cn';
import { todayISO } from '@/lib/date';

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
  // Periode ringkasan keuangan: harian, 7 hari terakhir, atau bulan berjalan.
  const [summaryPeriod, setSummaryPeriod] = useState<'DAILY' | 'WEEKLY' | 'MONTHLY'>('DAILY');

  // Slot Lapangan A & B + keuangan — semuanya diambil dari API (PostgreSQL)
  const [slotsFieldA, setSlotsFieldA] = useState<SlotData[]>([]);
  const [slotsFieldB, setSlotsFieldB] = useState<SlotData[]>([]);
  const [recentTransactions, setRecentTransactions] = useState<TransactionExportRow[]>([]);
  const [financeSummary, setFinanceSummary] = useState<FinanceSummary | null>(null);
  const [cashLedgers, setCashLedgers] = useState<CashLedgerRow[]>([]);
  const [ledgerTrend, setLedgerTrend] = useState<LedgerTrendPoint[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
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
  const [holidays, setHolidays] = useState<HolidayRow[]>([]);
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

      // Grafik tren selalu memakai jendela 7 hari yang berakhir di tanggal
      // operasional aktif, terlepas dari periode KPI yang dipilih.
      const trendEnd = new Date(`${date}T00:00:00.000Z`);
      const trendStart = new Date(trendEnd.getTime() - 6 * 86_400_000);
      const trendQuery = `start=${trendStart.toISOString().slice(0, 10)}&end=${date}`;

      const [calRes, sumRes, txRes, expRes, bookRes, holRes, ledgerRes, trendRes] = await Promise.all([
        fetch(`/api/v1/calendar?date=${date}`),
        fetch(`/api/v1/analytics/summary?${summaryQuery}`),
        fetch(`/api/v1/analytics/transactions?date=${date}`),
        fetch(`/api/v1/analytics/expenses?date=${date}`),
        fetch(`/api/v1/bookings?scope=admin&date=${date}`),
        fetch(`/api/v1/holidays`),
        fetch(`/api/v1/analytics/ledgers?${ledgerQuery}`),
        fetch(`/api/v1/analytics/ledgers?${trendQuery}`),
      ]);
      const cal = await calRes.json();
      const sum = await sumRes.json();
      const tx = await txRes.json();
      const exp = await expRes.json();
      const book = await bookRes.json();
      const hol = await holRes.json();
      const led = await ledgerRes.json();
      const trend = await trendRes.json();

      const toSlots = (arr: ApiSlot[]): SlotData[] =>
        arr.map((s) => ({ hour: s.hour, status: s.status, bookedBy: s.bookedBy, price: s.price }));

      if (cal?.success) {
        setSlotsFieldA(toSlots(cal.lapanganA.slots));
        setSlotsFieldB(toSlots(cal.lapanganB.slots));
      }
      if (sum?.success) {
        setFinanceSummary(sum.summary as FinanceSummary);
      }
      if (tx?.success) setRecentTransactions(tx.rows as TransactionExportRow[]);
      if (exp?.success) setExpenses(exp.rows as ExpenseRow[]);
      if (book?.success) setAdminBookings(book.bookings as AdminBookingRow[]);
      if (hol?.success) setHolidays(hol.rows as HolidayRow[]);
      if (led?.success) setCashLedgers(led.ledgers as CashLedgerRow[]);
      if (trend?.success) setLedgerTrend((trend.trend || []) as LedgerTrendPoint[]);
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
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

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

  // Dua buku kas wajib tampil terpisah — jangan pernah digabung menjadi satu saldo.
  const lapanganLedger = cashLedgers.find((ledger) => ledger.ledgerId === 'KAS_LAPANGAN');
  const parkirLedger = cashLedgers.find((ledger) => ledger.ledgerId === 'KAS_PARKIR');
  const todayBookings = [...adminBookings].sort((a, b) => a.startHour - b.startHour);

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

      <AdminSidebar
        activeTab={activeTab}
        onSelect={setActiveTab}
        collapsed={sidebarCollapsed}
        onToggleCollapsed={() => setSidebarCollapsed((value) => !value)}
        mobileOpen={sidebarOpen}
        onCloseMobile={() => setSidebarOpen(false)}
      />

      <div className={sidebarCollapsed ? 'min-h-screen lg:pl-20' : 'min-h-screen lg:pl-64'}>
        <header className="sticky top-0 z-30 flex min-h-[72px] items-center justify-between gap-3 border-b border-line bg-white/[0.9] px-4 py-3 backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl p-2 text-muted hover:bg-brand-mint/60 lg:hidden"
              aria-label="Buka menu"
            >
              <span className="material-symbols-outlined">menu</span>
            </button>
            <div className="min-w-0">
              <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                <span>Admin</span>
                <span className="material-symbols-outlined text-[12px]">chevron_right</span>
                <span className="truncate text-brand-emerald">{adminTabMeta(activeTab).group.toLowerCase()}</span>
              </nav>
              <h1 className="mt-0.5 truncate text-xl font-extrabold tracking-[-0.03em] text-ink">
                {adminTabMeta(activeTab).label}
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isLoading && <span className="hidden text-[11px] font-semibold text-brand-emerald sm:inline">Memuat data…</span>}
            <label className="sr-only" htmlFor="dashboard-date">Tanggal operasional</label>
            <input
              id="dashboard-date"
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="min-h-10 rounded-xl border border-line bg-white px-3 py-2 text-xs font-semibold text-ink outline-none focus:border-brand-emerald focus:ring-2 focus:ring-brand-emerald/15"
            />
            <span className="hidden h-10 w-10 items-center justify-center rounded-xl bg-brand-mint text-brand-strong sm:flex">
              <span className="material-symbols-outlined text-[18px]">admin_panel_settings</span>
            </span>
          </div>
        </header>

        <main className="mx-auto max-w-[1600px] space-y-6 p-4 sm:p-6 lg:p-8">
        
        {/* TAB DASHBOARD: ringkasan operasional & laporan singkat */}
        {activeTab === 'DASHBOARD' && (
          <DashboardOverview
            selectedDate={selectedDate}
            summaryPeriod={summaryPeriod}
            isLoading={isLoading}
            onShiftDate={shiftSelectedDate}
            onToday={() => setSelectedDate(todayISO())}
            onPeriodChange={setSummaryPeriod}
            onOpenTab={setActiveTab}
            grandTotalRev={grandTotalRev}
            periodLabel={periodLabel}
            totalBookingRev={totalBookingRev}
            bookingCount={bookingCount}
            lapanganLedger={lapanganLedger}
            parkirLedger={parkirLedger}
            occupancyPct={occupancyPct}
            bookedA={bookedA}
            bookedB={bookedB}
            totalSlotsA={totalSlotsA}
            totalSlotsB={totalSlotsB}
            occupancyA={occupancyA}
            occupancyB={occupancyB}
            netBalance={netBalance}
            revenueSegments={revenueSegments}
            revenueChartTotal={revenueChartTotal}
            revenueGradient={revenueGradient}
            bookingStatusCounts={bookingStatusCounts}
            bookingTotal={adminBookings.length}
            transactionCount={recentTransactions.length}
            expenseCount={expenses.length}
            todayBookings={todayBookings}
            ledgerTrend={ledgerTrend}
          />
        )}

        {/* TAB 1: ADVANCED CALENDAR WITH COLOR CODING */}
        {activeTab === 'CALENDAR' && (
          <CalendarPanel
            selectedDate={selectedDate}
            slotsFieldA={slotsFieldA}
            slotsFieldB={slotsFieldB}
            adminBookings={adminBookings}
            holidays={holidays}
            onDateChange={setSelectedDate}
            onReload={() => loadDashboard(selectedDate)}
          />
        )}

        {/* TAB 2: FINANCIAL ANALYTICS & GOOGLE SHEETS RECONCILIATION */}
        {activeTab === 'FINANCE' && (
          <FinancePanel
            selectedDate={selectedDate}
            summaryPeriod={summaryPeriod}
            onSummaryPeriodChange={setSummaryPeriod}
            recentTransactions={recentTransactions}
            expenses={expenses}
            cashLedgers={cashLedgers}
            financeSummary={financeSummary}
            holidays={holidays}
            syncInfo={syncInfo}
            syncNotice={syncNotice}
            syncTesting={syncTesting}
            syncBusy={syncBusy}
            serviceSettings={serviceSettings}
            serviceBusy={serviceBusy}
            onToggleService={handleToggleService}
            onTestWebhook={handleTestWebhook}
            onSyncSheets={handleSyncSheets}
            onSyncNotice={setSyncNotice}
            onReload={() => loadDashboard(selectedDate)}
          />
        )}
        {/* TAB 3: JADWAL SHIFT KARYAWAN */}
        {activeTab === 'HRIS' && <HrisPanel selectedDate={selectedDate} />}

        {activeTab === 'PAYROLL' && <PayrollPanel />}

        {activeTab === 'LANDING_CMS' && (
          <div className="space-y-5">
            <CmsVisualEditor />
            <CmsGlobalEditor />
            <details className="rounded-2xl border border-line bg-white p-4">
              <summary className="cursor-pointer text-sm font-extrabold text-ink">Navigasi lama (fallback — gunakan Global CMS)</summary>
              <p className="mt-2 text-xs text-muted">Navigasi Global CMS di atas dipakai lebih dulu. Editor ini hanya fallback bila daftar navigasi global kosong.</p>
              <div className="mt-3"><CmsNavigationEditor /></div>
            </details>
            <CmsRevisionHistory />
            <CmsMediaLibrary />
            <details className="rounded-2xl border border-line bg-white p-4">
              <summary className="cursor-pointer text-sm font-extrabold text-ink">Konten landing lama (kompatibilitas)</summary>
              <p className="mt-2 text-xs leading-relaxed text-muted">Pengaturan Hero, Galeri, dan Fasilitas lama tetap tersedia hingga konten telah dimigrasikan dan dipublikasikan melalui editor baru.</p>
              <div className="mt-4"><LandingCmsPanel /></div>
            </details>
          </div>
        )}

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

            <DashboardTable containerClassName="rounded-xl border border-outline-variant/20">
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
            </DashboardTable>

            <SecurityPanel />
          </div>
        )}

        </main>
      </div>
    </div>
  );
}
