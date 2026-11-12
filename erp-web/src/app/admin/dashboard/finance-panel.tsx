'use client';

import React, { useState } from 'react';
import type { TransactionExportRow } from '@/lib/types';
import FinanceOpsPanel from './finance-ops-panel';
import DashboardTable from './dashboard-table';
import {
  type CashLedgerRow,
  type ExpenseRow,
  type FinanceSummary,
  type HolidayRow,
  type ServiceSettingsInfo,
  type SyncInfo,
} from './dashboard-types';

interface FinancePanelProps {
  selectedDate: string;
  summaryPeriod: 'DAILY' | 'WEEKLY' | 'MONTHLY';
  onSummaryPeriodChange: (period: 'DAILY' | 'WEEKLY' | 'MONTHLY') => void;
  recentTransactions: TransactionExportRow[];
  expenses: ExpenseRow[];
  cashLedgers: CashLedgerRow[];
  financeSummary: FinanceSummary | null;
  holidays: HolidayRow[];
  syncInfo: SyncInfo | null;
  syncNotice: string;
  syncTesting: boolean;
  syncBusy: boolean;
  serviceSettings: ServiceSettingsInfo | null;
  serviceBusy: 'wa' | 'sheets' | null;
  onToggleService: (kind: 'wa' | 'sheets') => Promise<void>;
  onTestWebhook: () => Promise<void>;
  onSyncSheets: () => Promise<void>;
  onSyncNotice: (message: string) => void;
  onReload: () => Promise<void>;
}

/**
 * Tab keuangan: rekap transaksi, pengeluaran, export, sinkronisasi Sheets,
 * layanan, dan hari libur. State filter/form lokal dipisahkan dari page induk;
 * data bersama tetap dimuat oleh loadDashboard.
 */
export default function FinancePanel({
  selectedDate,
  summaryPeriod,
  onSummaryPeriodChange,
  recentTransactions,
  expenses,
  cashLedgers,
  financeSummary,
  holidays,
  syncInfo,
  syncNotice,
  syncTesting,
  syncBusy,
  serviceSettings,
  serviceBusy,
  onToggleService,
  onTestWebhook,
  onSyncSheets,
  onSyncNotice,
  onReload,
}: FinancePanelProps) {
  const [txSearch, setTxSearch] = useState('');
  const [txCategory, setTxCategory] = useState('ALL');
  const [txLedger, setTxLedger] = useState('ALL');
  const [txPage, setTxPage] = useState(1);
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
  const [newHoliday, setNewHoliday] = useState({ date: '', name: '' });
  const [holidayNotice, setHolidayNotice] = useState('');

  const triggerDownload = (url: string) => {
    const link = document.createElement('a');
    link.href = url;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportFinance = (format: 'csv' | 'xlsx' | 'pdf') => {
    const end = new Date(`${selectedDate}T00:00:00.000Z`);
    const start =
      summaryPeriod === 'WEEKLY'
        ? new Date(end.getTime() - 6 * 86_400_000)
        : summaryPeriod === 'MONTHLY'
          ? new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 1))
          : end;
    const iso = (date: Date) => date.toISOString().slice(0, 10);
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
      onSyncNotice(data.message ?? 'Reset data keuangan selesai.');
      if (data.success) await onReload();
    } catch (err: any) {
      onSyncNotice(`Reset gagal: ${err.message}`);
    }
  };

  const handleAddExpense = async (event: React.FormEvent) => {
    event.preventDefault();
    setExpenseMessage('');
    const nominal = Number(String(newExpense.nominal).replace(/[^\d]/g, ''));
    if (!newExpense.deskripsi.trim() || !nominal) {
      setExpenseMessage('Deskripsi dan nominal wajib diisi.');
      return;
    }
    try {
      let bukti: string | undefined;
      if (expenseProof) {
        const form = new FormData();
        form.append('file', expenseProof);
        form.append('folder', 'expenses');
        const upload = await fetch('/api/v1/uploads', { method: 'POST', body: form });
        const uploaded = await upload.json();
        if (!uploaded.success) {
          setExpenseMessage(uploaded.message ?? 'Gagal mengunggah bukti.');
          return;
        }
        bukti = uploaded.url as string;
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
      setExpenseMessage(
        data.message ?? (data.success ? 'Pengeluaran tersimpan.' : 'Gagal menyimpan.')
      );
      if (data.success) {
        setNewExpense({ kategori: 'OPERASIONAL', deskripsi: '', nominal: '', metode: 'TUNAI' });
        setExpenseProof(null);
        await onReload();
      }
    } catch (err: any) {
      setExpenseMessage(`Gagal menyimpan: ${err.message}`);
    }
  };

  const handleDeleteExpense = async (id: string) => {
    await fetch(`/api/v1/analytics/expenses?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    await onReload();
  };

  const handleUpdateExpense = async (event: React.FormEvent, id: string) => {
    event.preventDefault();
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
      setExpenseMessage(
        data.message ?? (data.success ? 'Pengeluaran diperbarui.' : 'Gagal memperbarui.')
      );
      if (data.success) {
        setEditingExpenseId(null);
        await onReload();
      }
    } catch (err: any) {
      setExpenseMessage(`Gagal memperbarui: ${err.message}`);
    }
  };

  const handleAddHoliday = async (event: React.FormEvent) => {
    event.preventDefault();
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
      await onReload();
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
      if (data.success) await onReload();
    } catch (err: any) {
      setHolidayNotice(`Gagal: ${err.message}`);
    }
  };

  const totalBookingRev = financeSummary?.totalBookingRevenue ?? 0;
  const grandTotalRev = financeSummary?.grandTotal ?? 0;
  const totalExpense = financeSummary?.totalExpense ?? 0;
  const netBalance = financeSummary?.netBalance ?? 0;
  const parkingRevenue = financeSummary?.totalExternalRevenue.parking ?? 0;
  const n8nActive = Boolean(syncInfo?.configured.sheets && syncInfo?.enabled?.sheetsSyncEnabled);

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
  const txExpense = expenses.reduce((sum, expense) => sum + Math.max(expense.nominal, 0), 0);
  const txChartTotal = Math.max(txRevenue + txExpense, 1);

  return (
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
                    onClick={() => onToggleService('sheets')}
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
                    onClick={onTestWebhook}
                    disabled={syncTesting}
                    className="px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-xs font-bold text-on-surface flex items-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-[16px]">bolt</span>
                    <span>{syncTesting ? 'Menguji...' : 'Uji Webhook'}</span>
                  </button>
                  <button
                    onClick={onSyncSheets}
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
                    onClick={() => onSummaryPeriodChange(p.key)}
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
            <DashboardTable containerClassName="rounded-xl border border-outline-variant/20">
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
            </DashboardTable>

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

              <DashboardTable minWidth={860}>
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
              </DashboardTable>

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
  );
}
