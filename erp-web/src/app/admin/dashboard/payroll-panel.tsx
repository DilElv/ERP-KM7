'use client';

import React, { useCallback, useEffect, useState } from 'react';

interface EmployeeOption {
  id: string;
  nama: string;
  posisi: string;
  status: 'ACTIVE' | 'INACTIVE';
  dailyRate?: number;
}

interface PayrollRow {
  id: string;
  employeeId: string;
  employeeName: string;
  position: string;
  period: string;
  baseSalary: number;
  allowance: number;
  deduction: number;
  bpjsKesehatan: number;
  bpjsKetenagakerjaan: number;
  taxPph21: number;
  workDays: number;
  ledgerCode: 'KAS_PARKIR' | 'KAS_LAPANGAN';
  netAmount: number;
  status: 'PENDING' | 'PAID';
  paidAt: string | null;
  note: string | null;
}

interface Totals {
  net: number;
  paid: number;
  pending: number;
}

const rupiah = (value: number) => `Rp ${value.toLocaleString('id-ID')}`;

const currentPeriod = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

const emptyForm = {
  employeeId: '',
  baseSalary: '',
  allowance: '',
  deduction: '',
  bpjsKesehatan: '',
  bpjsKetenagakerjaan: '',
  taxPph21: '',
  workDays: '',
  ledgerCode: 'KAS_LAPANGAN',
  note: '',
};

const emptyEdit = {
  baseSalary: '',
  allowance: '',
  deduction: '',
  bpjsKesehatan: '',
  bpjsKetenagakerjaan: '',
  taxPph21: '',
  workDays: '',
  ledgerCode: 'KAS_LAPANGAN',
  note: '',
};

const numeric = (value: string) => Number(value.replace(/[^\d]/g, '') || 0);

const netOf = (row: {
  baseSalary: string;
  allowance: string;
  deduction: string;
  bpjsKesehatan: string;
  bpjsKetenagakerjaan: string;
  taxPph21: string;
}) =>
  Math.max(
    numeric(row.baseSalary) +
      numeric(row.allowance) -
      numeric(row.deduction) -
      numeric(row.bpjsKesehatan) -
      numeric(row.bpjsKetenagakerjaan) -
      numeric(row.taxPph21),
    0
  );

export default function PayrollPanel() {
  const [period, setPeriod] = useState(currentPeriod());
  const [rows, setRows] = useState<PayrollRow[]>([]);
  const [totals, setTotals] = useState<Totals>({ net: 0, paid: 0, pending: 0 });
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [edit, setEdit] = useState(emptyEdit);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ attendanceDays: number; scheduledDays: number; dailyRate: number; note: string } | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const [payrollRes, employeeRes] = await Promise.all([
        fetch(`/api/v1/hris/payrolls?period=${period}`, { cache: 'no-store' }),
        fetch('/api/v1/hris/employees', { cache: 'no-store' }),
      ]);
      const payrollData = await payrollRes.json();
      const employeeData = await employeeRes.json();
      if (payrollData.success) {
        setRows(payrollData.rows);
        setTotals(payrollData.totals);
      }
      if (employeeData.success) {
        setEmployees((employeeData.employees as EmployeeOption[]).filter((e) => e.status === 'ACTIVE'));
      }
    } catch (err: any) {
      setNotice(`Gagal memuat payroll: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }, [period]);

  useEffect(() => {
    void load();
  }, [load]);

  const runPreview = async () => {
    if (!form.employeeId) {
      setNotice('Pilih karyawan terlebih dahulu untuk menghitung dari absensi.');
      return;
    }
    setNotice('');
    try {
      const res = await fetch(
        `/api/v1/hris/payrolls/preview?employeeId=${encodeURIComponent(form.employeeId)}&period=${period}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (!data.success) throw new Error(data.message);
      setPreview({
        attendanceDays: data.attendanceDays,
        scheduledDays: data.scheduledDays,
        dailyRate: data.dailyRate,
        note: data.note,
      });
      if (data.suggestedBaseSalary > 0) {
        setForm((prev) => ({
          ...prev,
          baseSalary: String(data.suggestedBaseSalary),
          workDays: String(data.suggestedWorkDays),
          note: prev.note || data.note,
        }));
      }
      setNotice(data.note);
    } catch (err: any) {
      setNotice(`Gagal menghitung: ${err.message}`);
    }
  };

  const autoGenerate = async () => {
    if (!window.confirm(`Buat payroll otomatis untuk semua karyawan aktif berupah harian pada periode ${period}?`)) return;
    setNotice('');
    try {
      const res = await fetch('/api/v1/hris/payrolls/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ period }),
      });
      const data = await res.json();
      setNotice(data.message ?? (data.success ? 'Payroll otomatis dibuat.' : 'Gagal membuat payroll otomatis.'));
      if (data.success) await load();
    } catch (err: any) {
      setNotice(`Gagal: ${err.message}`);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice('');
    if (!form.employeeId) {
      setNotice('Pilih karyawan terlebih dahulu.');
      return;
    }
    try {
      const res = await fetch('/api/v1/hris/payrolls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: form.employeeId,
          period,
          baseSalary: numeric(form.baseSalary),
          allowance: numeric(form.allowance),
          deduction: numeric(form.deduction),
          bpjsKesehatan: numeric(form.bpjsKesehatan),
          bpjsKetenagakerjaan: numeric(form.bpjsKetenagakerjaan),
          taxPph21: numeric(form.taxPph21),
          workDays: numeric(form.workDays),
          ledgerCode: form.ledgerCode,
          note: form.note,
        }),
      });
      const data = await res.json();
      setNotice(data.message ?? (data.success ? 'Payroll dibuat.' : 'Gagal membuat payroll.'));
      if (data.success) {
        setForm(emptyForm);
        setPreview(null);
        await load();
      }
    } catch (err: any) {
      setNotice(`Gagal: ${err.message}`);
    }
  };

  const startEdit = (row: PayrollRow) => {
    setEditingId(row.id);
    setEdit({
      baseSalary: String(row.baseSalary),
      allowance: String(row.allowance),
      deduction: String(row.deduction),
      bpjsKesehatan: String(row.bpjsKesehatan),
      bpjsKetenagakerjaan: String(row.bpjsKetenagakerjaan),
      taxPph21: String(row.taxPph21),
      workDays: String(row.workDays),
      ledgerCode: row.ledgerCode,
      note: row.note ?? '',
    });
  };

  const handleUpdate = async (e: React.FormEvent, id: string) => {
    e.preventDefault();
    setNotice('');
    try {
      const res = await fetch('/api/v1/hris/payrolls', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          baseSalary: numeric(edit.baseSalary),
          allowance: numeric(edit.allowance),
          deduction: numeric(edit.deduction),
          bpjsKesehatan: numeric(edit.bpjsKesehatan),
          bpjsKetenagakerjaan: numeric(edit.bpjsKetenagakerjaan),
          taxPph21: numeric(edit.taxPph21),
          workDays: numeric(edit.workDays),
          ledgerCode: edit.ledgerCode,
          note: edit.note,
        }),
      });
      const data = await res.json();
      setNotice(data.message ?? (data.success ? 'Payroll diperbarui.' : 'Gagal memperbarui.'));
      if (data.success) {
        setEditingId(null);
        await load();
      }
    } catch (err: any) {
      setNotice(`Gagal: ${err.message}`);
    }
  };

  const toggleStatus = async (row: PayrollRow) => {
    setNotice('');
    try {
      const next = row.status === 'PAID' ? 'PENDING' : 'PAID';
      const res = await fetch('/api/v1/hris/payrolls', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: row.id, status: next }),
      });
      const data = await res.json();
      setNotice(
        data.message ??
          (data.success
            ? next === 'PAID'
              ? 'Gaji dibayar dan dicatat sebagai pengeluaran GAJI pada buku kas terpilih.'
              : 'Status pembayaran dibatalkan.'
            : 'Gagal mengubah status.')
      );
      if (data.success) await load();
    } catch (err: any) {
      setNotice(`Gagal: ${err.message}`);
    }
  };

  const remove = async (row: PayrollRow) => {
    if (!window.confirm(`Hapus payroll ${row.employeeName} periode ${row.period}?`)) return;
    setNotice('');
    try {
      const res = await fetch(`/api/v1/hris/payrolls?id=${encodeURIComponent(row.id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      setNotice(data.message ?? (data.success ? 'Payroll dihapus.' : 'Gagal menghapus.'));
      if (data.success) await load();
    } catch (err: any) {
      setNotice(`Gagal: ${err.message}`);
    }
  };

  const componentInputs = [
    { key: 'baseSalary' as const, label: 'Gaji Pokok' },
    { key: 'allowance' as const, label: 'Tunjangan' },
    { key: 'deduction' as const, label: 'Potongan lain' },
    { key: 'bpjsKesehatan' as const, label: 'BPJS Kesehatan' },
    { key: 'bpjsKetenagakerjaan' as const, label: 'BPJS Ketenagakerjaan' },
    { key: 'taxPph21' as const, label: 'PPh 21' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-outline-variant/20 bg-white p-4 sm:p-5">
        <div>
          <h2 className="text-lg font-bold text-on-surface">Penggajian Karyawan</h2>
          <p className="mt-0.5 text-[11px] text-on-surface-variant">
            Satu baris per karyawan per bulan. Gaji dapat dihitung dari absensi + upah harian, lalu dibebankan ke buku kas pilihan.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
            Periode
            <input
              type="month"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="mt-1 block rounded-lg border border-outline-variant bg-white px-3 py-2 text-xs font-normal text-on-surface outline-none focus:border-secondary"
            />
          </label>
          <button
            type="button"
            onClick={() => void autoGenerate()}
            disabled={busy}
            className="rounded-lg bg-secondary-container px-3 py-2 text-xs font-bold text-on-secondary-container disabled:opacity-50"
          >
            Hitung Otomatis Semua
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: 'Total Gaji', value: totals.net, cls: 'text-on-surface' },
          { label: 'Sudah Dibayar', value: totals.paid, cls: 'text-secondary' },
          { label: 'Belum Dibayar', value: totals.pending, cls: 'text-on-surface-variant' },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-outline-variant/20 bg-white p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
              {item.label}
            </p>
            <p className={`mt-1 text-xl font-bold ${item.cls}`}>{rupiah(item.value)}</p>
          </div>
        ))}
      </div>

      <form onSubmit={handleCreate} className="space-y-3 rounded-xl border border-outline-variant/20 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-on-surface">Tambah Payroll</h3>
          <button
            type="button"
            onClick={() => void runPreview()}
            className="rounded-lg border border-secondary/40 bg-secondary-container/30 px-3 py-1.5 text-[11px] font-bold text-on-secondary-container"
          >
            Hitung dari Absensi
          </button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={form.employeeId}
            onChange={(e) => setForm((p) => ({ ...p, employeeId: e.target.value }))}
            className="rounded-lg border border-outline-variant/30 bg-white px-3 py-2 text-xs text-on-surface lg:col-span-2"
          >
            <option value="">Pilih karyawan…</option>
            {employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.nama} · {employee.posisi}
                {employee.dailyRate ? ` · Rp ${employee.dailyRate.toLocaleString('id-ID')}/hari` : ''}
              </option>
            ))}
          </select>
          <input
            value={form.workDays}
            onChange={(e) => setForm((p) => ({ ...p, workDays: e.target.value.replace(/[^\d]/g, '') }))}
            inputMode="numeric"
            placeholder="Hari kerja"
            className="rounded-lg border border-outline-variant/30 bg-white px-3 py-2 text-xs text-on-surface"
          />
          <select
            value={form.ledgerCode}
            onChange={(e) => setForm((p) => ({ ...p, ledgerCode: e.target.value }))}
            className="rounded-lg border border-outline-variant/30 bg-white px-3 py-2 text-xs text-on-surface"
          >
            <option value="KAS_LAPANGAN">Beban: Kas Lapangan</option>
            <option value="KAS_PARKIR">Beban: Kas Parkir</option>
          </select>
          {componentInputs.map((field) => (
            <input
              key={field.key}
              value={form[field.key]}
              onChange={(e) => setForm((p) => ({ ...p, [field.key]: e.target.value.replace(/[^\d]/g, '') }))}
              inputMode="numeric"
              placeholder={field.label}
              className="rounded-lg border border-outline-variant/30 bg-white px-3 py-2 text-xs text-on-surface"
            />
          ))}
          <input
            value={form.note}
            onChange={(e) => setForm((p) => ({ ...p, note: e.target.value }))}
            placeholder="Catatan (opsional)"
            className="rounded-lg border border-outline-variant/30 bg-white px-3 py-2 text-xs text-on-surface lg:col-span-2"
          />
          <div className="flex items-center justify-between rounded-lg bg-surface-container px-3 py-2 text-xs lg:col-span-2">
            <span className="font-semibold text-on-surface-variant">Gaji bersih</span>
            <span className="font-bold text-on-surface">{rupiah(netOf(form))}</span>
          </div>
        </div>
        {preview && (
          <p className="rounded-lg bg-surface-container p-2 text-[11px] text-on-surface-variant">
            Absensi hadir: <strong>{preview.attendanceDays}</strong> hari · shift terjadwal: {preview.scheduledDays} · upah harian: {rupiah(preview.dailyRate)}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {notice && <p className="text-[11px] text-on-surface-variant">{notice}</p>}
          <button
            type="submit"
            disabled={busy}
            className="ml-auto rounded-lg bg-secondary px-4 py-2 text-xs font-bold text-on-secondary disabled:opacity-50"
          >
            Simpan Payroll
          </button>
        </div>
      </form>

      <div className="overflow-hidden rounded-xl border border-outline-variant/20 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1040px] text-left text-xs">
            <thead className="border-b border-outline-variant bg-surface-container text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">
              <tr>
                <th className="px-4 py-3">Karyawan</th>
                <th className="px-4 py-3">Gaji Pokok</th>
                <th className="px-4 py-3">Tunjangan</th>
                <th className="px-4 py-3">Potongan + BPJS + PPh</th>
                <th className="px-4 py-3">Hari</th>
                <th className="px-4 py-3">Net</th>
                <th className="px-4 py-3">Kas</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/15">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-on-surface-variant">
                    Belum ada payroll untuk periode ini.
                  </td>
                </tr>
              ) : (
                rows.map((row) =>
                  editingId === row.id ? (
                    <tr key={row.id} className="bg-surface-container/40">
                      <td className="px-4 py-3 font-semibold text-on-surface">
                        {row.employeeName}
                        <span className="mt-0.5 block text-[10px] font-normal text-on-surface-variant">{row.position}</span>
                      </td>
                      {(['baseSalary', 'allowance', 'deduction', 'bpjsKesehatan', 'bpjsKetenagakerjaan', 'taxPph21'] as const).map((key) => (
                        <td key={key} className="px-4 py-3">
                          <input
                            value={edit[key]}
                            onChange={(e) => setEdit((p) => ({ ...p, [key]: e.target.value.replace(/[^\d]/g, '') }))}
                            inputMode="numeric"
                            className="w-24 rounded-lg border border-outline-variant/30 bg-white px-2 py-1 text-xs text-on-surface"
                          />
                        </td>
                      ))}
                      <td className="px-4 py-3 font-bold text-on-surface">{rupiah(netOf(edit))}</td>
                      <td className="px-4 py-3">
                        <select
                          value={edit.ledgerCode}
                          onChange={(e) => setEdit((p) => ({ ...p, ledgerCode: e.target.value }))}
                          className="rounded-lg border border-outline-variant/30 bg-white px-2 py-1 text-[11px]"
                        >
                          <option value="KAS_LAPANGAN">Kas Lapangan</option>
                          <option value="KAS_PARKIR">Kas Parkir</option>
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-surface-container px-2 py-1 text-[10px] font-bold text-on-surface-variant">{row.status}</span>
                      </td>
                      <td className="px-4 py-3">
                        <form onSubmit={(e) => handleUpdate(e, row.id)} className="flex justify-end gap-1">
                          <button type="submit" className="rounded-lg bg-secondary px-2.5 py-1.5 text-[11px] font-bold text-on-secondary">Simpan</button>
                          <button type="button" onClick={() => setEditingId(null)} className="rounded-lg border border-outline-variant bg-white px-2.5 py-1.5 text-[11px] font-bold text-on-surface">Batal</button>
                        </form>
                      </td>
                    </tr>
                  ) : (
                    <tr key={row.id} className="transition-colors hover:bg-surface-container/40">
                      <td className="px-4 py-3">
                        <span className="font-semibold text-on-surface">{row.employeeName}</span>
                        <span className="mt-0.5 block text-[10px] text-on-surface-variant">
                          {row.position}
                          {row.note ? ` · ${row.note}` : ''}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-on-surface-variant">{rupiah(row.baseSalary)}</td>
                      <td className="px-4 py-3 text-on-surface-variant">{rupiah(row.allowance)}</td>
                      <td className="px-4 py-3 text-on-surface-variant">
                        {rupiah(row.deduction + row.bpjsKesehatan + row.bpjsKetenagakerjaan + row.taxPph21)}
                        <span className="mt-0.5 block text-[10px]">
                          BPJS {rupiah(row.bpjsKesehatan + row.bpjsKetenagakerjaan)} · PPh {rupiah(row.taxPph21)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-on-surface-variant">{row.workDays || '-'}</td>
                      <td className="px-4 py-3 font-bold text-on-surface">{rupiah(row.netAmount)}</td>
                      <td className="px-4 py-3 text-[11px] text-on-surface-variant">
                        {row.ledgerCode === 'KAS_PARKIR' ? 'Kas Parkir' : 'Kas Lapangan'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-1 text-[10px] font-bold ${
                            row.status === 'PAID'
                              ? 'bg-secondary-container text-on-secondary-container'
                              : 'bg-tertiary-container text-on-tertiary-container'
                          }`}
                        >
                          {row.status === 'PAID' ? 'Dibayar' : 'Menunggu'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap justify-end gap-1">
                          <a
                            href={`/api/v1/hris/payrolls/${encodeURIComponent(row.id)}/payslip`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-lg border border-outline-variant bg-white px-2.5 py-1.5 text-[11px] font-bold text-on-surface"
                          >
                            Slip PDF
                          </a>
                          <button
                            onClick={() => toggleStatus(row)}
                            className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                              row.status === 'PAID'
                                ? 'border border-outline-variant bg-white text-on-surface'
                                : 'bg-secondary text-on-secondary'
                            }`}
                          >
                            {row.status === 'PAID' ? 'Batalkan' : 'Tandai Dibayar'}
                          </button>
                          <button onClick={() => startEdit(row)} className="rounded-lg border border-outline-variant bg-white px-2.5 py-1.5 text-[11px] font-bold text-on-surface">
                            Edit
                          </button>
                          <button onClick={() => remove(row)} className="rounded-lg bg-error-container px-2.5 py-1.5 text-[11px] font-bold text-on-error-container">
                            Hapus
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                )
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
