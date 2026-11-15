'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { todayISO } from '@/lib/date';

const HOURS = Array.from({ length: 18 }, (_, index) => index + 6);
const MAX_DURATION = 6;

const pad = (hour: number) => String(hour).padStart(2, '0');

/**
 * Panel pencarian di hero. Panel ini tidak mengarang status slot: pilihan
 * pengguna diteruskan ke form booking yang menjalankan validasi sebenarnya.
 */
export function QuickSchedulePanel() {
  const router = useRouter();
  const [field, setField] = useState<'A' | 'B'>('A');
  const [date, setDate] = useState(todayISO);
  const [hour, setHour] = useState(19);
  const [endHour, setEndHour] = useState(21);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!date || date < todayISO()) {
      setError('Pilih tanggal hari ini atau tanggal setelahnya.');
      return;
    }

    setError('');
    setLoading(true);
    const params = new URLSearchParams({
      field,
      date,
      hour: String(hour),
      duration: String(endHour - hour),
    });
    router.push(`/jadwal-tarif?${params.toString()}#booking-form`);
  }

  const selectClass =
    'mt-1 w-full appearance-none rounded-xl border border-[#E7E5DE] bg-[#F8F7F2] px-3 py-3 text-sm font-medium text-[#252924] outline-none transition focus:border-[#42834B] focus:ring-4 focus:ring-[#42834B]/10';

  return (
    <form
      onSubmit={submit}
    className="rounded-2xl border border-[#E7EEE8] bg-[#F8FAF7] p-3 sm:p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="grid w-full grid-cols-2 gap-1 rounded-xl bg-[#E8EEE8] p-1">
          {(['A', 'B'] as const).map((value) => (
            <button key={value} type="button" onClick={() => setField(value)} className={`rounded-lg py-2 text-xs font-extrabold transition ${field === value ? 'bg-[#0B8A66] text-white shadow-sm' : 'text-[#627063] hover:bg-white'}`}>
              Lapangan {value}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block text-xs font-semibold text-[#4D574D]">
          Lapangan
          <div className="mt-1 rounded-xl border border-[#E7E5DE] bg-white px-3 py-3 text-sm font-semibold text-[#252924]">Lapangan {field} · {field === 'A' ? '25×15m' : '20×13m'}</div>
        </label>

        <label className="block text-xs font-semibold text-[#4D574D]">
          Tanggal
          <input
            type="date"
            min={todayISO()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={selectClass}
            required
          />
        </label>

        <label className="block text-xs font-semibold text-[#4D574D]">
          Jam mulai
          <select className={selectClass} value={hour} onChange={(e) => { const next = Number(e.target.value); setHour(next); setEndHour((current) => Math.min(Math.max(current, next + 1), Math.min(next + MAX_DURATION, 24))); }}>
            {HOURS.map((value) => (
              <option key={value} value={value}>{pad(value)}:00</option>
            ))}
          </select>
        </label>

        <label className="block text-xs font-semibold text-[#4D574D]">
          Jam selesai
          <select className={selectClass} value={endHour} onChange={(e) => setEndHour(Number(e.target.value))}>
            {Array.from({ length: Math.min(MAX_DURATION, 24 - hour) }, (_, index) => hour + index + 1).map((value) => (
              <option key={value} value={value}>{pad(value)}:00</option>
            ))}
          </select>
        </label>

        <div className="flex flex-col justify-end sm:col-span-2">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#102D21] px-4 py-3 text-sm font-extrabold text-white transition duration-200 hover:-translate-y-0.5 hover:bg-[#087A59] focus:outline-none focus:ring-4 focus:ring-[#B4E884]/35 disabled:cursor-wait disabled:opacity-70"
          >
            {loading ? 'Membuka form…' : 'Cek Jadwal'}
            {!loading && <span className="material-symbols-outlined text-[18px]">arrow_outward</span>}
          </button>
        </div>
      </div>

      <p className="mt-2 px-1 text-[11px] text-[#667066]">
        Pilihan: Lapangan {field}, {pad(hour)}:00–{pad(endHour)}:00 WIB.
      </p>
      {error && <p role="alert" className="mt-2 px-1 text-xs font-medium text-[#B42318]">{error}</p>}
    </form>
  );
}
