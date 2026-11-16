'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

interface LedgerSummary {
  ledgerId: 'KAS_PARKIR' | 'KAS_LAPANGAN';
  name: string;
  income: number;
  expense: number;
  transferIn: number;
  transferOut: number;
  net: number;
  transactions: number;
  openingBalance: number;
  endingBalance: number;
}

interface TrendPoint {
  date: string;
  KAS_PARKIR: { income: number; expense: number; net: number };
  KAS_LAPANGAN: { income: number; expense: number; net: number };
}

interface TransferRow {
  id: string;
  fromLedger: string;
  toLedger: string;
  amount: number;
  description: string;
  transferDate: string;
  actorName: string | null;
}

interface ClosingRow {
  id: string;
  ledgerId: string;
  closingDate: string;
  openingBalance: number;
  totalIncome: number;
  totalExpense: number;
  totalTransferIn: number;
  totalTransferOut: number;
  closingBalance: number;
  note: string | null;
  closedByName: string | null;
}

interface RefundRow {
  id: string;
  bookingCode: string;
  customerName: string;
  fieldName: string;
  amount: number;
  reason: string;
  status: string;
  requestedByName: string | null;
  requestedAt: string;
}

const rupiah = (value: number) => `Rp ${value.toLocaleString('id-ID')}`;
const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString().slice(0, 10);
};

const ledgerLabel = (value: string) => (value === 'KAS_PARKIR' ? 'Kas Parkir' : 'Kas Lapangan');

export default function FinanceOpsPanel({ selectedDate }: { selectedDate: string }) {
  const [start, setStart] = useState(daysAgo(13));
  const [end, setEnd] = useState(today());
  const [ledgers, setLedgers] = useState<LedgerSummary[]>([]);
  const [trend, setTrend] = useState<TrendPoint[]>([]);
  const [transfers, setTransfers] = useState<TransferRow[]>([]);
  const [closings, setClosings] = useState<ClosingRow[]>([]);
  const [refunds, setRefunds] = useState<RefundRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [transferForm, setTransferForm] = useState({
    fromLedger: 'KAS_LAPANGAN',
    toLedger: 'KAS_PARKIR',
    amount: '',
    description: '',
    transferDate: selectedDate || today(),
  });
  const [closingDate, setClosingDate] = useState(selectedDate || today());
  const [closingNote, setClosingNote] = useState('');
  const [closeSchedule, setCloseSchedule] = useState({ day: 28, hour: 23, minute: 59 });
  const [scheduleNotice, setScheduleNotice] = useState('');
  const expenseInput = useRef<HTMLInputElement | null>(null);
  const transactionInput = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const [ledgerRes, transferRes, closingRes, refundRes] = await Promise.all([
        fetch(`/api/v1/analytics/ledgers?start=${start}&end=${end}`, { cache: 'no-store' }),
        fetch(`/api/v1/finance/transfers?start=${start}&end=${end}`, { cache: 'no-store' }),
        fetch(`/api/v1/finance/closings?start=${start}&end=${end}`, { cache: 'no-store' }),
        fetch('/api/v1/refunds?status=PENDING', { cache: 'no-store' }),
      ]);
      const [ledgerData, transferData, closingData, refundData] = await Promise.all([
        ledgerRes.json(),
        transferRes.json(),
        closingRes.json(),
        refundRes.json(),
      ]);
      if (ledgerData.success) {
        setLedgers(ledgerData.ledgers as LedgerSummary[]);
        setTrend(ledgerData.trend as TrendPoint[]);
      }
      if (transferData.success) setTransfers(transferData.rows as TransferRow[]);
      if (closingData.success) setClosings(closingData.rows as ClosingRow[]);
      if (refundData.success) setRefunds(refundData.rows as RefundRow[]);
    } catch (err: any) {
      setError(`Gagal memuat data keuangan: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }, [start, end]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    fetch('/api/v1/admin/finance/closing-settings', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => { if (data.success) setCloseSchedule(data.settings); })
      .catch(() => undefined);
  }, []);

  const saveCloseSchedule = async () => {
    const res = await fetch('/api/v1/admin/finance/closing-settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(closeSchedule),
    });
    const data = await res.json();
    setScheduleNotice(data.message ?? '');
  };

  useEffect(() => {
    setTransferForm((prev) => ({ ...prev, transferDate: selectedDate || today() }));
    setClosingDate(selectedDate || today());
  }, [selectedDate]);

  const chart = useMemo(() => {
    if (trend.length === 0) return null;
    const width = 640;
    const height = 170;
    const pad = 28;
    const maxAbs = Math.max(
      1,
      ...trend.flatMap((point) => [Math.abs(point.KAS_PARKIR.net), Math.abs(point.KAS_LAPANGAN.net)])
    );
    const x = (index: number) =>
      pad + (index * (width - pad * 2)) / Math.max(trend.length - 1, 1);
    const y = (value: number) =>
      height / 2 - (value / maxAbs) * (height / 2 - pad);
    const line = (key: 'KAS_PARKIR' | 'KAS_LAPANGAN') =>
      trend.map((point, index) => `${x(index)},${y(point[key].net)}`).join(' ');
    return { width, height, pad, x, y, line, maxAbs };
  }, [trend]);

  const submitTransfer = async (event: React.FormEvent) => {
    event.preventDefault();
    setNotice('');
    setError('');
    try {
      const res = await fetch('/api/v1/finance/transfers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...transferForm,
          amount: Number(transferForm.amount || 0),
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message);
      setNotice(data.message);
      setTransferForm((prev) => ({ ...prev, amount: '', description: '' }));
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const removeTransfer = async (row: TransferRow) => {
    if (!window.confirm(`Hapus transfer ${rupiah(row.amount)} (${row.transferDate})?`)) return;
    const res = await fetch(`/api/v1/finance/transfers?id=${encodeURIComponent(row.id)}`, { method: 'DELETE' });
    const data = await res.json();
    setNotice(data.message ?? '');
    if (!data.success) setError(data.message);
    await load();
  };

  const closeDay = async (ledgerId: 'KAS_PARKIR' | 'KAS_LAPANGAN') => {
    setNotice('');
    setError('');
    try {
      const res = await fetch('/api/v1/finance/closings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ledgerId, date: closingDate, note: closingNote }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message);
      setNotice(data.message);
      setClosingNote('');
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const reopenDay = async (row: ClosingRow) => {
    if (!window.confirm(`Buka kembali tutup buku ${ledgerLabel(row.ledgerId)} ${row.closingDate}?`)) return;
    const res = await fetch(
      `/api/v1/finance/closings?ledgerId=${encodeURIComponent(row.ledgerId)}&date=${encodeURIComponent(row.closingDate)}`,
      { method: 'DELETE' }
    );
    const data = await res.json();
    setNotice(data.message ?? '');
    if (!data.success) setError(data.message);
    await load();
  };

  const reviewRefund = async (row: RefundRow, action: 'APPROVE' | 'REJECT') => {
    const note = window.prompt(
      action === 'APPROVE' ? 'Catatan persetujuan refund (opsional):' : 'Alasan penolakan:',
      action === 'APPROVE' ? 'Refund disetujui.' : ''
    );
    if (note === null) return;
    const res = await fetch('/api/v1/refunds', {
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
      const form = new FormData();
      form.append('file', file);
      const res = await fetch(endpoint, { method: 'POST', body: form });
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

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-outline-variant/20 bg-white p-4 sm:p-5">
        <div>
          <h2 className="text-lg font-bold text-on-surface">Operasional Buku Kas</h2>
          <p className="mt-0.5 text-[11px] text-on-surface-variant">
            Transfer antar kas, saldo awal/akhir harian, tutup buku, refund berjenjang, dan import CSV.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
            Dari
            <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="mt-1 block rounded-lg border border-outline-variant/40 bg-white px-3 py-2 text-xs" />
          </label>
          <label className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
            Sampai
            <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="mt-1 block rounded-lg border border-outline-variant/40 bg-white px-3 py-2 text-xs" />
          </label>
          <button onClick={() => void load()} disabled={busy} className="rounded-lg bg-secondary-container px-3 py-2 text-xs font-bold text-on-secondary-container disabled:opacity-50">
            {busy ? 'Memuat…' : 'Muat Ulang'}
          </button>
        </div>
      </div>

      {(notice || error) && (
        <div className={`rounded-xl border p-3 text-xs ${error ? 'border-error/30 bg-error-container/40 text-error' : 'border-secondary/30 bg-secondary-container/30 text-on-secondary-container'}`}>
          {error || notice}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {ledgers.map((row) => (
          <div key={row.ledgerId} className="rounded-2xl border border-outline-variant/20 bg-white p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-on-surface">{row.name}</h3>
              <span className="rounded-full bg-surface-container px-2 py-0.5 text-[10px] font-bold text-on-surface-variant">{row.transactions} transaksi</span>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-on-surface">{rupiah(row.endingBalance)}</p>
            <p className="text-[11px] text-on-surface-variant">Saldo akhir per {end}</p>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
              <div><dt className="text-on-surface-variant">Saldo awal</dt><dd className="font-semibold">{rupiah(row.openingBalance)}</dd></div>
              <div><dt className="text-on-surface-variant">Masuk</dt><dd className="font-semibold text-emerald-700">{rupiah(row.income)}</dd></div>
              <div><dt className="text-on-surface-variant">Keluar</dt><dd className="font-semibold text-rose-700">{rupiah(row.expense)}</dd></div>
              <div><dt className="text-on-surface-variant">Transfer</dt><dd className="font-semibold">+{rupiah(row.transferIn)} / -{rupiah(row.transferOut)}</dd></div>
            </dl>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-outline-variant/20 bg-white p-4 sm:p-5">
        <h3 className="text-sm font-bold text-on-surface">Tren Arus Kas Harian</h3>
        <p className="text-[11px] text-on-surface-variant">Neto harian per buku kas (pendapatan − pengeluaran ± transfer).</p>
        {chart ? (
          <div className="mt-3 overflow-x-auto">
            <svg viewBox={`0 0 ${chart.width} ${chart.height}`} className="min-w-[520px] w-full" role="img" aria-label="Grafik tren arus kas">
              <line x1={chart.pad} y1={chart.height / 2} x2={chart.width - chart.pad} y2={chart.height / 2} stroke="#DCE5EE" strokeDasharray="4 4" />
              <polyline points={chart.line('KAS_LAPANGAN')} fill="none" stroke="#0B8A66" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
              <polyline points={chart.line('KAS_PARKIR')} fill="none" stroke="#D97706" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
              {trend.map((point, index) => (
                <circle key={`l-${point.date}`} cx={chart.x(index)} cy={chart.y(point.KAS_LAPANGAN.net)} r="2.5" fill="#0B8A66" />
              ))}
              {trend.map((point, index) => (
                <circle key={`p-${point.date}`} cx={chart.x(index)} cy={chart.y(point.KAS_PARKIR.net)} r="2.5" fill="#D97706" />
              ))}
            </svg>
            <div className="mt-2 flex flex-wrap gap-4 text-[11px] text-on-surface-variant">
              <span className="inline-flex items-center gap-1"><span className="h-2 w-3 rounded bg-[#0B8A66]" /> Kas Lapangan</span>
              <span className="inline-flex items-center gap-1"><span className="h-2 w-3 rounded bg-[#D97706]" /> Kas Parkir</span>
              <span>Skala maks: {rupiah(chart.maxAbs)}</span>
            </div>
          </div>
        ) : (
          <p className="mt-3 text-xs text-on-surface-variant">Belum ada data tren pada rentang ini.</p>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-outline-variant/20 bg-white p-4 sm:p-5">
          <h3 className="text-sm font-bold text-on-surface">Transfer Antar Buku Kas</h3>
          <form onSubmit={submitTransfer} className="mt-3 grid gap-2 sm:grid-cols-2">
            <select value={transferForm.fromLedger} onChange={(e) => setTransferForm((p) => ({ ...p, fromLedger: e.target.value }))} className="rounded-lg border border-outline-variant/40 bg-white px-3 py-2 text-xs">
              <option value="KAS_LAPANGAN">Dari Kas Lapangan</option>
              <option value="KAS_PARKIR">Dari Kas Parkir</option>
            </select>
            <select value={transferForm.toLedger} onChange={(e) => setTransferForm((p) => ({ ...p, toLedger: e.target.value }))} className="rounded-lg border border-outline-variant/40 bg-white px-3 py-2 text-xs">
              <option value="KAS_PARKIR">Ke Kas Parkir</option>
              <option value="KAS_LAPANGAN">Ke Kas Lapangan</option>
            </select>
            <input type="number" min="1" required placeholder="Nominal" value={transferForm.amount} onChange={(e) => setTransferForm((p) => ({ ...p, amount: e.target.value }))} className="rounded-lg border border-outline-variant/40 bg-white px-3 py-2 text-xs" />
            <input type="date" value={transferForm.transferDate} onChange={(e) => setTransferForm((p) => ({ ...p, transferDate: e.target.value }))} className="rounded-lg border border-outline-variant/40 bg-white px-3 py-2 text-xs" />
            <input required placeholder="Keterangan" value={transferForm.description} onChange={(e) => setTransferForm((p) => ({ ...p, description: e.target.value }))} className="rounded-lg border border-outline-variant/40 bg-white px-3 py-2 text-xs sm:col-span-2" />
            <button type="submit" className="rounded-lg bg-secondary-container px-3 py-2 text-xs font-bold text-on-secondary-container sm:col-span-2">Catat Transfer</button>
          </form>
          <div className="mt-3 max-h-56 space-y-2 overflow-auto">
            {transfers.map((row) => (
              <div key={row.id} className="flex items-start justify-between gap-2 rounded-lg border border-outline-variant/20 p-2 text-[11px]">
                <div>
                  <p className="font-semibold text-on-surface">{rupiah(row.amount)} · {ledgerLabel(row.fromLedger)} → {ledgerLabel(row.toLedger)}</p>
                  <p className="text-on-surface-variant">{row.transferDate} · {row.description}{row.actorName ? ` · ${row.actorName}` : ''}</p>
                </div>
                <button onClick={() => void removeTransfer(row)} className="text-error" aria-label="Hapus transfer"><span className="material-symbols-outlined text-[16px]">delete</span></button>
              </div>
            ))}
            {transfers.length === 0 && <p className="text-xs text-on-surface-variant">Belum ada transfer pada rentang ini.</p>}
          </div>
        </div>

        <div className="rounded-2xl border border-outline-variant/20 bg-white p-4 sm:p-5">
          <h3 className="text-sm font-bold text-on-surface">Tutup Buku Harian</h3>
          <p className="mt-1 text-[11px] text-on-surface-variant">Laporan berjalan berstatus sementara; tutup buku mengunci snapshot masing-masing kas.</p>
          <div className="mt-3 rounded-lg bg-surface-container-low p-3">
            <p className="text-xs font-bold text-on-surface">Jadwal tutup otomatis bulanan (WIB)</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <label className="text-[11px]">Tanggal <input aria-label="Tanggal tutup buku bulanan" type="number" min={1} max={28} value={closeSchedule.day} onChange={e => setCloseSchedule(s => ({ ...s, day: Number(e.target.value) }))} className="ml-1 w-16 rounded border px-2 py-1" /></label>
              <label className="text-[11px]">Jam <input aria-label="Jam tutup buku bulanan" type="time" value={`${String(closeSchedule.hour).padStart(2, '0')}:${String(closeSchedule.minute).padStart(2, '0')}`} onChange={e => { const [hour, minute] = e.target.value.split(':').map(Number); setCloseSchedule(s => ({ ...s, hour, minute })); }} className="ml-1 rounded border px-2 py-1" /></label>
              <button onClick={() => void saveCloseSchedule()} className="rounded-lg bg-secondary-container px-3 py-2 text-xs font-bold text-on-secondary-container">Simpan jadwal</button>
              {scheduleNotice && <span role="status" className="text-[11px] text-on-surface-variant">{scheduleNotice}</span>}
            </div>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <input type="date" value={closingDate} onChange={(e) => setClosingDate(e.target.value)} className="rounded-lg border border-outline-variant/40 bg-white px-3 py-2 text-xs" />
            <input placeholder="Catatan (opsional)" value={closingNote} onChange={(e) => setClosingNote(e.target.value)} className="rounded-lg border border-outline-variant/40 bg-white px-3 py-2 text-xs" />
            <button onClick={() => void closeDay('KAS_LAPANGAN')} className="rounded-lg bg-secondary-container px-3 py-2 text-xs font-bold text-on-secondary-container">Tutup Kas Lapangan</button>
            <button onClick={() => void closeDay('KAS_PARKIR')} className="rounded-lg bg-[#FEF3C7] px-3 py-2 text-xs font-bold text-[#92400E]">Tutup Kas Parkir</button>
          </div>
          <div className="mt-3 max-h-56 space-y-2 overflow-auto">
            {closings.map((row) => (
              <div key={row.id} className="rounded-lg border border-outline-variant/20 p-2 text-[11px]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-on-surface">{ledgerLabel(row.ledgerId)} · {row.closingDate}</p>
                    <p className="text-on-surface-variant">Awal {rupiah(row.openingBalance)} · Masuk {rupiah(row.totalIncome)} · Keluar {rupiah(row.totalExpense)} · Akhir <strong className="text-on-surface">{rupiah(row.closingBalance)}</strong></p>
                  </div>
                  <button onClick={() => void reopenDay(row)} className="text-[10px] font-bold text-primary">Buka</button>
                </div>
              </div>
            ))}
            {closings.length === 0 && <p className="text-xs text-on-surface-variant">Belum ada tutup buku pada rentang ini.</p>}
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-outline-variant/20 bg-white p-4 sm:p-5">
          <h3 className="text-sm font-bold text-on-surface">Refund Menunggu Persetujuan</h3>
          <div className="mt-3 space-y-2">
            {refunds.map((row) => (
              <div key={row.id} className="rounded-lg border border-outline-variant/20 p-3 text-[11px]">
                <p className="font-semibold text-on-surface">{row.bookingCode} · {row.customerName}</p>
                <p className="text-on-surface-variant">{rupiah(row.amount)} · {row.fieldName}</p>
                <p className="mt-1 text-on-surface-variant">Alasan: {row.reason}</p>
                <p className="text-on-surface-variant">Diajukan: {row.requestedByName ?? '-'}</p>
                <div className="mt-2 flex gap-2">
                  <button onClick={() => void reviewRefund(row, 'APPROVE')} className="rounded-lg bg-secondary px-3 py-1.5 text-[11px] font-bold text-on-secondary">Setujui</button>
                  <button onClick={() => void reviewRefund(row, 'REJECT')} className="rounded-lg border border-error/40 px-3 py-1.5 text-[11px] font-bold text-error">Tolak</button>
                </div>
              </div>
            ))}
            {refunds.length === 0 && <p className="text-xs text-on-surface-variant">Tidak ada pengajuan refund menunggu.</p>}
          </div>
        </div>

        <div className="rounded-2xl border border-outline-variant/20 bg-white p-4 sm:p-5">
          <h3 className="text-sm font-bold text-on-surface">Import CSV</h3>
          <p className="mt-1 text-[11px] text-on-surface-variant">
            Transaksi: <code>Tanggal,Kategori,Deskripsi,Nominal,Metode</code> · Pengeluaran: <code>Tanggal,Kategori,Deskripsi,Nominal,Metode,Ledger</code>
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <input ref={transactionInput} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void importCsv(file, '/api/v1/analytics/transactions/import', 'Import transaksi'); }} />
            <input ref={expenseInput} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void importCsv(file, '/api/v1/analytics/expenses/import', 'Import pengeluaran'); }} />
            <button onClick={() => transactionInput.current?.click()} className="rounded-lg border border-outline-variant/40 px-3 py-2 text-xs font-bold">Import Transaksi</button>
            <button onClick={() => expenseInput.current?.click()} className="rounded-lg border border-outline-variant/40 px-3 py-2 text-xs font-bold">Import Pengeluaran</button>
          </div>
        </div>
      </div>
    </section>
  );
}
