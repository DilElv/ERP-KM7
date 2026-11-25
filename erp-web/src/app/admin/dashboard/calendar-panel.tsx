'use client';

import React, { useMemo, useState } from 'react';
import { determineSlotColor } from '@/modules/calendar/color-logic';
import { todayISO } from '@/lib/date';
import { paymentMethodLabel, paymentStageLabel } from '@/lib/payment-label';
import { BOOKING_STATUS_LABEL, PAYMENT_STATUS_LABEL } from './dashboard-labels';
import DashboardTable from './dashboard-table';
import {
  BOOKINGS_PER_PAGE,
  bookingStatusClass,
  paymentStatusClass,
  type AdminBookingRow,
  type BookingInstallmentInfo,
  type BookingInstallmentRow,
  type HolidayRow,
  type SlotData,
} from './dashboard-types';

interface CalendarPanelProps {
  selectedDate: string;
  slotsFieldA: SlotData[];
  slotsFieldB: SlotData[];
  adminBookings: AdminBookingRow[];
  holidays: HolidayRow[];
  onDateChange: (date: string) => void;
  onReload: () => Promise<void>;
}

/**
 * Tab kalender operasional: grid slot, booking manual, reschedule, dan
 * verifikasi DP/pelunasan. Semua state lokal tab ini dipisahkan dari dashboard
 * agar page induk hanya memuat data bersama (slot, booking, hari libur).
 */
export default function CalendarPanel({
  selectedDate,
  slotsFieldA,
  slotsFieldB,
  adminBookings,
  holidays,
  onDateChange,
  onReload,
}: CalendarPanelProps) {
  const [calendarField, setCalendarField] = useState<'ALL' | 'A' | 'B'>('ALL');
  const [calendarAction, setCalendarAction] = useState<'BOOK' | 'BLOCK'>('BOOK');
  const [selectedCalendarSlots, setSelectedCalendarSlots] = useState<string[]>([]);
  const [bookingSearch, setBookingSearch] = useState('');
  const [bookingStatusFilter, setBookingStatusFilter] = useState('ALL');
  const [bookingPaymentFilter, setBookingPaymentFilter] = useState('ALL');
  const [bookingPage, setBookingPage] = useState(1);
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
  const [manualPayment, setManualPayment] = useState({
    method: 'TRANSFER',
    note: '',
    proof: null as File | null,
  });
  const [installmentInfo, setInstallmentInfo] = useState<Record<string, BookingInstallmentInfo>>({});
  const [paymentStage, setPaymentStage] = useState<'DP' | 'SETTLEMENT'>('DP');

  // Navigasi tanggal operasional tanpa reload halaman.
  const shiftSelectedDate = (days: number) => {
    const next = new Date(`${selectedDate}T00:00:00.000Z`);
    next.setUTCDate(next.getUTCDate() + days);
    onDateChange(next.toISOString().slice(0, 10));
  };

  const normalizedSearch = bookingSearch.trim().toLowerCase();
  const filteredBookings = adminBookings.filter((booking) => {
    if (bookingStatusFilter !== 'ALL' && booking.status !== bookingStatusFilter) return false;
    if (
      bookingPaymentFilter !== 'ALL' &&
      (booking.paymentStatus ?? 'NONE') !== bookingPaymentFilter
    ) {
      return false;
    }
    if (!normalizedSearch) return true;
    return [booking.bookingCode, booking.customerName, booking.customerPhone, booking.fieldName]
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
  const visibleFields: Array<'A' | 'B'> = calendarField === 'ALL' ? ['A', 'B'] : [calendarField];
  const holidayDateSet = useMemo(() => new Set(holidays.map((holiday) => holiday.date)), [holidays]);
  const isHoliday = holidayDateSet.has(selectedDate);
  const bookedA = slotsFieldA.filter((slot) => slot.status === 'BOOKED').length;
  const bookedB = slotsFieldB.filter((slot) => slot.status === 'BOOKED').length;
  const fieldAClosedAllDay =
    (slotsFieldA.length > 0 && slotsFieldA.every((slot) => slot.status === 'BLOCKED')) ||
    (isHoliday && bookedA === 0);
  const fieldBClosedAllDay =
    (slotsFieldB.length > 0 && slotsFieldB.every((slot) => slot.status === 'BLOCKED')) ||
    (isHoliday && bookedB === 0);

  const handleToggleSlot = async (field: 'A' | 'B', hour: number) => {
    const slots = field === 'A' ? slotsFieldA : slotsFieldB;
    const slot = slots.find((entry) => entry.hour === hour);
    if (!slot || slot.status === 'BOOKED') return;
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
    await onReload();
  };

  const selectAllAvailableSlots = (field: 'A' | 'B') => {
    const slots = field === 'A' ? slotsFieldA : slotsFieldB;
    const keys = slots
      .filter((slot) => slot.status !== 'BOOKED')
      .map((slot) => `${field}-${slot.hour}`);
    setSelectedCalendarSlots((current) => Array.from(new Set([...current, ...keys])));
  };

  const clearSelectedCalendarSlots = () => setSelectedCalendarSlots([]);

  const applySelectedSlotAction = async (action: 'BLOCK' | 'UNBLOCK') => {
    if (!selectedCalendarSlots.length) {
      setBookingNotice('Pilih slot terlebih dahulu dengan tombol Pilih Semua pada lapangan terkait.');
      return;
    }
    const label = action === 'BLOCK' ? 'blokir' : 'buka kembali';
    if (
      !window.confirm(
        `${label[0].toUpperCase()}${label.slice(1)} ${selectedCalendarSlots.length} slot terpilih? Slot booking tidak akan diubah.`
      )
    ) {
      return;
    }
    await Promise.all(
      selectedCalendarSlots.map(async (key) => {
        const [field, hour] = key.split('-') as ['A' | 'B', string];
        await fetch('/api/v1/calendar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            field,
            date: selectedDate,
            hour: Number(hour),
            action,
            reason: 'Blokir Admin',
          }),
        });
      })
    );
    setSelectedCalendarSlots([]);
    setBookingNotice(`${selectedCalendarSlots.length} slot berhasil diproses.`);
    await onReload();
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
        (item) =>
          item.fieldCode === field && item.startHour <= slot.hour && item.endHour > slot.hour
      );
      if (booking) {
        setRescheduleId(booking.id);
        setRescheduleForm({
          date: booking.date,
          startHour: booking.startHour,
          endHour: booking.endHour,
        });
        setBookingNotice(
          `Booking ${booking.bookingCode} dipilih. Ubah tanggal atau jamnya dari tabel booking.`
        );
        document
          .getElementById(`booking-${booking.id}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
      setBookingNotice(
        data.message ?? (data.success ? 'Booking manual tersimpan.' : 'Gagal membuat booking manual.')
      );
      if (data.success) {
        setManualBookingOpen(false);
        await onReload();
      }
    } catch (err: any) {
      setBookingNotice(`Gagal: ${err.message}`);
    }
  };

  const handleVoidInstallment = async (booking: AdminBookingRow, item: BookingInstallmentRow) => {
    if (
      !window.confirm(
        `Batalkan pembayaran ${item.kind === 'DP' ? 'DP' : 'Pelunasan'} Rp ${item.amount.toLocaleString('id-ID')} untuk ${booking.bookingCode}?\nSaldo ledger akan dikurangi lewat baris reversal.`
      )
    ) {
      return;
    }
    setBookingNotice('');
    try {
      const res = await fetch(
        `/api/v1/bookings/${encodeURIComponent(booking.bookingCode)}/installments`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ installmentId: item.id, action: 'VOID', note: 'Reversal oleh admin' }),
        }
      );
      const data = await res.json();
      setBookingNotice(data.message ?? (data.success ? 'Pembayaran dibatalkan.' : 'Gagal membatalkan.'));
      if (data.success) {
        await loadInstallments(booking.bookingCode);
        await onReload();
      }
    } catch (err: any) {
      setBookingNotice(`Gagal: ${err.message}`);
    }
  };

  const handleCancelBooking = async (booking: AdminBookingRow) => {
    if (
      !window.confirm(
        `Batalkan ${booking.bookingCode}?\nSlot akan dilepas dan refund dicatat di ledger bila booking sudah lunas.`
      )
    ) {
      return;
    }
    setBookingNotice('');
    try {
      const res = await fetch(`/api/v1/bookings/${encodeURIComponent(booking.bookingCode)}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Dibatalkan admin' }),
      });
      const data = await res.json();
      setBookingNotice(data.message ?? (data.success ? 'Booking dibatalkan.' : 'Gagal membatalkan.'));
      await onReload();
    } catch (err: any) {
      setBookingNotice(`Gagal: ${err.message}`);
    }
  };

  const handleRescheduleBooking = async (event: React.FormEvent, booking: AdminBookingRow) => {
    event.preventDefault();
    setBookingNotice('');
    try {
      const res = await fetch(
        `/api/v1/bookings/${encodeURIComponent(booking.bookingCode)}/reschedule`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(rescheduleForm),
        }
      );
      const data = await res.json();
      setBookingNotice(data.message ?? (data.success ? 'Jadwal dipindahkan.' : 'Gagal memindahkan.'));
      if (data.success) {
        setRescheduleId(null);
        await onReload();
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
        setPaymentStage(dp && dp.status !== 'VERIFIED' ? 'DP' : settlement ? 'SETTLEMENT' : 'DP');
      }
    } catch {
      /* detail pembayaran opsional; form tetap bisa dipakai */
    }
  };

  const handleConfirmManualPayment = async (event: React.FormEvent, booking: AdminBookingRow) => {
    event.preventDefault();
    setBookingNotice('');
    try {
      let proofUrl: string | undefined;
      if (manualPayment.proof) {
        const form = new FormData();
        form.append('file', manualPayment.proof);
        form.append('folder', 'payments');
        const upload = await fetch('/api/v1/uploads', { method: 'POST', body: form });
        const uploaded = await upload.json();
        if (!uploaded.success) {
          throw new Error(uploaded.message || 'Gagal mengunggah bukti pembayaran.');
        }
        proofUrl = uploaded.url;
      }
      const res = await fetch(
        `/api/v1/bookings/${encodeURIComponent(booking.bookingCode)}/confirm-payment`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            paymentMethod: manualPayment.method,
            proofUrl,
            note: manualPayment.note,
            paymentStage,
          }),
        }
      );
      const data = await res.json();
      setBookingNotice(data.message ?? (data.success ? 'Pembayaran dikonfirmasi.' : 'Gagal mengonfirmasi.'));
      if (data.success) {
        setPaymentConfirmId(null);
        setManualPayment({ method: 'TRANSFER', note: '', proof: null });
        await onReload();
      }
    } catch (err: any) {
      setBookingNotice(`Gagal: ${err.message}`);
    }
  };

  return (
          <div className="space-y-6">
            {/* Toolbar jadwal: navigasi hari + filter lapangan */}
            <div className="km7-toolbar">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <p className="km7-eyebrow">Ruang kerja operasional</p>
                    <h2 className="mt-1 text-lg font-extrabold tracking-tight text-on-surface">Jadwal Lapangan</h2>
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
                      onClick={() => onDateChange(todayISO())}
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
            <details className="rounded-2xl border border-outline-variant/20 bg-white px-4 py-3 text-xs shadow-[0_8px_24px_rgba(15,38,28,0.04)]">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-bold text-on-surface">
                <span className="inline-flex items-center gap-2"><span className="material-symbols-outlined text-sm text-secondary">palette</span>Panduan status slot</span>
                <span className="text-[11px] font-semibold text-on-surface-variant">Buka panduan</span>
              </summary>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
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
            </details>

            {/* Dual Pitch Grid */}
            <div className={`grid grid-cols-1 gap-6 ${visibleFields.length > 1 ? 'lg:grid-cols-2' : ''}`}>
              
              {/* LAPANGAN A */}
              {visibleFields.includes('A') && (
               <div className="km7-workspace-panel p-5 space-y-4">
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
               <div className="km7-workspace-panel p-5 space-y-4">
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
                <DashboardTable minWidth={980}>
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
                                                {paymentStageLabel(item.kind)} Rp{' '}
                                                {item.amount.toLocaleString('id-ID')}
                                                {item.paymentMethod ? ` · ${paymentMethodLabel(item.paymentMethod)}` : ''} · {item.status}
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
                                          return `Verifikasi ${paymentStageLabel(paymentStage)} Tim ${b.customerName || '-'} Rp ${amount.toLocaleString('id-ID')} via ${paymentMethodLabel(manualPayment.method)} untuk ${b.bookingCode}. Ledger Kas Lapangan bertambah setelah diverifikasi.`;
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
                </DashboardTable>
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

  );
}
