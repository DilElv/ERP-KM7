'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { pricingService } from '@/modules/pricing/pricing';
import { todayISO } from '@/lib/date';
import { validateBookingRequest } from '@/lib/validation/booking';
import type { DayType } from '@/lib/types';

interface BookingResult {
  success: boolean;
  message?: string;
  bookingCode?: string;
  totalAmount?: number;
  paymentUrl?: string;
}

interface AvailabilitySlot {
  hour: number;
  status: 'AVAILABLE' | 'BOOKED' | 'BLOCKED';
}

export interface BookingSelection {
  field?: string;
  date?: string;
  hour?: string;
  duration?: string;
}

const START_HOURS = Array.from({ length: 18 }, (_, i) => i + 6); // 06:00 - 23:00
const MAX_DURATION = 6;

const DAY_TYPE_LABEL: Record<DayType, string> = {
  MONDAY: 'Senin (I Like Monday)',
  WEEKDAY: 'Selasa - Jumat',
  WEEKEND_HOLIDAY: 'Sabtu - Minggu / Libur Nasional',
};

const rupiah = (n: number) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n);

const pad = (h: number) => String(h).padStart(2, '0');

/** Form booking ringkas — kirim ke /api/v1/bookings dengan estimasi harga live. */
export function BookingForm({ initialSelection }: { initialSelection?: BookingSelection }) {
  const initialField = initialSelection?.field === 'B' ? 'B' : 'A';
  const initialDate = initialSelection?.date && initialSelection.date >= todayISO() ? initialSelection.date : todayISO();
  const parsedHour = Number(initialSelection?.hour);
  const initialHour = Number.isInteger(parsedHour) && parsedHour >= 6 && parsedHour <= 23 ? parsedHour : 19;
  const parsedDuration = Number(initialSelection?.duration);
  const initialDuration = Number.isInteger(parsedDuration) && parsedDuration >= 1 && parsedDuration <= MAX_DURATION && initialHour + parsedDuration <= 24 ? parsedDuration : Math.min(2, 24 - initialHour);

  const [field, setField] = useState<'A' | 'B'>(initialField);
  const [date, setDate] = useState(initialDate);
  const [hour, setHour] = useState(initialHour);
  const [endHour, setEndHour] = useState(Math.min(initialHour + initialDuration, 24));
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<BookingResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [availability, setAvailability] = useState<AvailabilitySlot[]>([]);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);

  const hours = useMemo(
    () => Array.from({ length: Math.max(endHour - hour, 1) }, (_, i) => hour + i),
    [hour, endHour]
  );
  const breakdown = useMemo(() => pricingService.getPriceBreakdown(date, hours), [date, hours]);
  const unavailableHours = useMemo(
    () => hours.filter((selectedHour) => availability.find((slot) => slot.hour === selectedHour)?.status !== 'AVAILABLE'),
    [availability, hours]
  );
  const rangeUnavailable = availability.length > 0 && unavailableHours.length > 0;

  useEffect(() => {
    let cancelled = false;
    const loadAvailability = async () => {
      setAvailabilityLoading(true);
      try {
        const response = await fetch(`/api/v1/bookings?field=${field}&date=${date}`, { cache: 'no-store' });
        const data = await response.json();
        if (!cancelled && data?.success) setAvailability(data.slots as AvailabilitySlot[]);
      } catch {
        if (!cancelled) setAvailability([]);
      } finally {
        if (!cancelled) setAvailabilityLoading(false);
      }
    };
    void loadAvailability();
    const timer = window.setInterval(loadAvailability, 20_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [field, date]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();

    // Kunci anti klik-ganda: cegah dua permintaan booking sekaligus.
    if (submitting) return;

    if (rangeUnavailable) {
      setResult(null);
      setError(`Jam ${unavailableHours.map((value) => `${pad(value)}:00`).join(', ')} baru saja tidak tersedia. Pilih jam lain ya.`);
      return;
    }

    // Aturan yang sama dengan server — pesan errornya pun identik.
    const validation = validateBookingRequest({
      field,
      date,
      startHour: hour,
      endHour,
      customerName: name,
      customerPhone: phone,
    });

    if (!validation.ok) {
      setResult(null);
      setError(validation.message);
      return;
    }

    setError(null);
    setResult(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/v1/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          field: validation.data.fieldName,
          date: validation.data.bookingDate,
          startHour: validation.data.startHour,
          endHour: validation.data.endHour,
          customerName: validation.data.customerName,
          customerPhone: validation.data.customerPhone,
        }),
      });

      let data: BookingResult;
      try {
        data = (await res.json()) as BookingResult;
      } catch {
        data = {
          success: false,
          message: `Server tidak merespons dengan benar (kode ${res.status}). Coba lagi sebentar.`,
        };
      }
      setResult(data);
    } catch (err) {
      setResult({
        success: false,
        message:
          err instanceof Error
            ? `Tidak bisa menghubungi server: ${err.message}`
            : 'Terjadi kesalahan. Periksa koneksi internet Anda.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  const inputCls =
    'w-full rounded-xl border border-[#DCE5EE] bg-white px-4 py-3.5 text-[#0A1A2F] placeholder:text-[#9AA8B8] focus:border-[#12B886] focus:outline-none focus:ring-2 focus:ring-[#12B886]/25 transition [color-scheme:light]';
  const labelCls = 'mb-2 block text-[13px] font-semibold text-[#3E4F63]';

  return (
    <form id="booking-form"
      onSubmit={onSubmit}
      className="rounded-2xl border border-[#E5ECF3] bg-white p-6 shadow-[0_20px_50px_rgba(10,26,47,0.08)] md:p-8"
    >
      <h3 className="text-xl font-extrabold tracking-tight text-[#0A1A2F]">Booking Slot</h3>
      <p className="mt-1 text-[13px] text-[#5C6B7F]">
        Isi data di bawah, lalu kami arahkan ke pembayaran.
      </p>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className={labelCls}>Nama / Tim</label>
          <input
            className={inputCls}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="cth. Serpong United"
            required
          />
        </div>
        <div>
          <label className={labelCls}>No. WhatsApp</label>
          <input
            className={inputCls}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="08xx xxxx xxxx"
            required
          />
        </div>
        <div>
          <label className={labelCls}>Pilih Lapangan</label>
          <select className={inputCls} value={field} onChange={(e) => setField(e.target.value as 'A' | 'B')}>
            <option value="A">Lapangan A (25x15m)</option>
            <option value="B">Lapangan B (20x13m)</option>
          </select>
        </div>
        <div>
          <label className={labelCls}>Pilih Tanggal</label>
          <input
            type="date"
            className={inputCls}
            min={todayISO()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </div>
        <div>
          <label className={labelCls}>Jam Mulai</label>
          <select
            className={inputCls}
            value={hour}
            onChange={(e) => {
              const next = Number(e.target.value);
              setHour(next);
              setEndHour((current) => {
                const minimum = next + 1;
                const maximum = Math.min(next + MAX_DURATION, 24);
                return Math.min(Math.max(current, minimum), maximum);
              });
            }}
          >
            {START_HOURS.map((h) => (
              <option key={h} value={h}>
                {pad(h)}:00
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Jam Selesai</label>
          <select className={inputCls} value={endHour} onChange={(e) => setEndHour(Number(e.target.value))}>
            {Array.from({ length: Math.min(MAX_DURATION, 24 - hour) }, (_, i) => hour + i + 1).map((h) => (
              <option key={h} value={h}>
                {pad(h)}:00
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Estimasi harga */}
      <div className="mt-5 rounded-xl border border-[#E5ECF3] bg-[#F7FAF9] p-4">
        <div className="flex items-center justify-between text-[12px] font-medium text-[#5C6B7F]">
          <span>
            {pad(hour)}:00 – {pad(endHour)}:00 · {DAY_TYPE_LABEL[breakdown.dayType]}
          </span>
        </div>
        {breakdown.hours.map((l) => (
          <div
            key={l.hour}
            className="mt-2 flex items-center justify-between text-[12px] text-[#5C6B7F]"
          >
            <span>
              Jam {pad(l.hour)}:00{' '}
              <span className="text-[#9AA8B8]">(pro-rata {rupiah(l.ratePer2Hours)}/2 jam)</span>
            </span>
            <span className="font-medium text-[#0A1A2F]">{rupiah(l.hourlyRate)}</span>
          </div>
        ))}
        <div className="mt-3 flex items-center justify-between border-t border-[#E5ECF3] pt-3">
          <span className="text-[13px] text-[#5C6B7F]">Estimasi Total</span>
          <span className="text-lg font-extrabold text-[#0B8A66]">{rupiah(breakdown.total)}</span>
        </div>
        <p
          className={`mt-3 text-[11px] font-semibold ${
            rangeUnavailable ? 'text-[#B42318]' : 'text-[#0B8A66]'
          }`}
        >
          {availabilityLoading
            ? 'Memeriksa ketersediaan slot…'
            : rangeUnavailable
              ? `Tidak tersedia: ${unavailableHours.map((value) => `${pad(value)}:00`).join(', ')}`
              : 'Slot tersedia saat ini — jadwal tersinkron dengan dashboard dan WhatsApp.'}
        </p>
      </div>

      <button
        type="submit"
        disabled={submitting || availabilityLoading || rangeUnavailable}
        className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#0B8A66] py-4 font-semibold text-white transition-all hover:bg-[#096F53] hover:shadow-[0_12px_30px_rgba(11,138,102,0.28)] disabled:opacity-60"
      >
        {submitting ? 'Memproses…' : 'Lanjutkan Pembayaran'}
        {!submitting && <span className="material-symbols-outlined text-[20px]">arrow_outward</span>}
      </button>

      {error && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-3 rounded-xl border border-[#FECDCA] bg-[#FEF3F2] p-4 text-sm leading-relaxed text-[#B42318]"
        >
          <span className="material-symbols-outlined mt-0.5 shrink-0 text-[20px]">error</span>
          <p>{error}</p>
        </div>
      )}

      {result && (
        <div
          className={`mt-5 rounded-xl border p-4 text-sm leading-relaxed ${
            result.success
              ? 'border-[#12B886]/30 bg-[#E8F7F1] text-[#0B7A5C]'
              : 'border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]'
          }`}
        >
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined mt-0.5 shrink-0 text-[20px]">
              {result.success ? 'check_circle' : 'error'}
            </span>
            <div>
              <p>{result.message}</p>
              {result.success && result.bookingCode && (
                <p className="mt-2 text-[#0A1A2F]">
                  Kode booking: <span className="font-mono font-bold">{result.bookingCode}</span>
                  {typeof result.totalAmount === 'number' && (
                    <>
                      {' '}
                      · Total <span className="font-bold">{rupiah(result.totalAmount)}</span>
                    </>
                  )}
                </p>
              )}
              {result.success && result.paymentUrl && (
                <a
                  href={result.paymentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex items-center gap-2 rounded-full bg-[#0B8A66] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#096F53]"
                >
                  Bayar Sekarang
                  <span className="material-symbols-outlined text-[16px]">open_in_new</span>
                </a>
              )}
              {result.success && result.bookingCode && (
                <div className="mt-3 space-y-3">
                  <div className="rounded-xl border border-[#12B886]/30 bg-white/70 p-3 text-[12px] leading-relaxed text-[#0A1A2F]">
                    <p className="font-semibold">Pembayaran DP / pelunasan</p>
                    <p className="mt-1 text-[#5C6B7F]">
                      DP minimal{' '}
                      <strong className="text-[#0B7A5C]">
                        {rupiah(Math.min(300_000, result.totalAmount ?? 0))}
                      </strong>
                      . Unggah bukti transfer Anda di halaman rincian booking. Admin memverifikasi manual.
                    </p>
                  </div>
                  <a
                    href={`/booking/${encodeURIComponent(result.bookingCode)}?phone=${encodeURIComponent(phone)}`}
                    className="inline-flex items-center gap-2 rounded-full border border-[#12B886]/40 bg-white px-5 py-2.5 text-sm font-semibold text-[#0B7A5C] hover:bg-[#E8F7F1]"
                  >
                    <span className="material-symbols-outlined text-[18px]">receipt_long</span>
                    Lihat Rincian &amp; Unggah Bukti
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
