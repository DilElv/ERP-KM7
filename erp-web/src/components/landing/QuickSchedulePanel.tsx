'use client';

import { FormEvent, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { todayISO } from '@/lib/date';

const HOURS = Array.from({ length: 18 }, (_, index) => index + 6);
const DURATIONS = [1, 2, 3, 4];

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
  const [duration, setDuration] = useState(2);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const endHour = useMemo(() => Math.min(hour + duration, 24), [hour, duration]);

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
      duration: String(Math.min(duration, 24 - hour)),
    });
    router.push(`/jadwal-tarif?${params.toString()}#booking-form`);
  }

  const selectClass =
    'mt-1 w-full appearance-none rounded-xl border border-[#E7E5DE] bg-[#F8F7F2] px-3 py-3 text-sm font-medium text-[#252924] outline-none transition focus:border-[#42834B] focus:ring-4 focus:ring-[#42834B]/10';

  return (
    <form
      onSubmit={submit}
      className="rounded-[24px] border border-white/30 bg-[#F9FAF6]/95 p-3 shadow-[0_22px_55px_rgba(0,0,0,0.28)] backdrop-blur-md sm:p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
        <div>
          <p className="text-sm font-bold text-[#252924]">Cek jadwal pertandingan</p>
          <p className="text-xs text-[#667066]">Pilih detail, lalu cek ketersediaan slot terbaru.</p>
        </div>
        <span className="rounded-full bg-[#EAF2E9] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#35713E]">
          Slot Live
        </span>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.15fr_1.2fr_0.85fr_0.85fr_1.2fr]">
        <label className="block text-xs font-semibold text-[#4D574D]">
          Lapangan
          <select className={selectClass} value={field} onChange={(e) => setField(e.target.value as 'A' | 'B')}>
            <option value="A">Lapangan A · 25×15m</option>
            <option value="B">Lapangan B · 20×13m</option>
          </select>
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
          <select className={selectClass} value={hour} onChange={(e) => { const next = Number(e.target.value); setHour(next); setDuration((current) => Math.min(current, 24 - next)); }}>
            {HOURS.map((value) => (
              <option key={value} value={value}>{pad(value)}:00</option>
            ))}
          </select>
        </label>

        <label className="block text-xs font-semibold text-[#4D574D]">
          Durasi
          <select className={selectClass} value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
            {DURATIONS.filter((value) => hour + value <= 24).map((value) => (
              <option key={value} value={value}>{value} jam</option>
            ))}
          </select>
        </label>

        <div className="flex flex-col justify-end">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#367440] px-4 py-3 text-sm font-extrabold text-white transition duration-200 hover:-translate-y-0.5 hover:bg-[#285A30] hover:shadow-[0_10px_22px_rgba(54,116,64,0.30)] focus:outline-none focus:ring-4 focus:ring-[#B4E884]/35 disabled:cursor-wait disabled:opacity-70"
          >
            {loading ? 'Membuka form…' : 'Cek Ketersediaan'}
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
