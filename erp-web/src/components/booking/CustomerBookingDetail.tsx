'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { BRAND, waLink } from '@/lib/landing-data';

interface Installment {
  id: string;
  kind: 'DP' | 'SETTLEMENT';
  amount: number;
  status: string;
  paymentMethod: string | null;
  proofUrl: string | null;
  note: string | null;
  verifiedAt: string | null;
}

interface BookingView {
  bookingCode: string;
  customerName: string;
  customerPhoneMasked: string;
  fieldName: string;
  bookingDate: string;
  startHour: number;
  endHour: number;
  totalAmount: number;
  status: string;
  paymentStatus: string;
  verifiedAmount: number;
  remainingAmount: number;
  minimumDp: number;
  installments: Installment[];
}

const rupiah = (value: number) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value);

const pad = (h: number) => String(h).padStart(2, '0');

const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00+07:00`).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  });

const statusLabel: Record<string, string> = {
  PENDING: 'Menunggu pembayaran',
  REVIEW: 'Menunggu verifikasi admin',
  VERIFIED: 'Terverifikasi',
  REJECTED: 'Ditolak — unggah ulang',
  VOID: 'Dibatalkan',
};

const statusTone: Record<string, string> = {
  PENDING: 'bg-amber-50 text-amber-800 border-amber-200',
  REVIEW: 'bg-sky-50 text-sky-800 border-sky-200',
  VERIFIED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  REJECTED: 'bg-rose-50 text-rose-800 border-rose-200',
  VOID: 'bg-slate-100 text-slate-600 border-slate-200',
};

export default function CustomerBookingDetail({
  bookingCode,
  initialPhone,
}: {
  bookingCode: string;
  initialPhone: string;
}) {
  const [phone, setPhone] = useState(initialPhone);
  const [phoneInput, setPhoneInput] = useState(initialPhone);
  const [booking, setBooking] = useState<BookingView | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [uploadKind, setUploadKind] = useState<'DP' | 'SETTLEMENT' | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async (phoneValue: string) => {
    if (!phoneValue.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch(
        `/api/v1/bookings/${encodeURIComponent(bookingCode)}/public?phone=${encodeURIComponent(phoneValue)}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Data booking tidak ditemukan.');
      setBooking(data.booking as BookingView);
      setPhone(phoneValue);
    } catch (err: any) {
      setBooking(null);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [bookingCode]);

  useEffect(() => {
    if (initialPhone) void load(initialPhone);
  }, [initialPhone, load]);

  const proofSrc = (url: string | null) => {
    if (!url || !booking) return '';
    if (url.startsWith('/api/v1/uploads/payments/')) {
      const filename = url.split('/').pop() ?? '';
      return `/api/v1/bookings/${encodeURIComponent(booking.bookingCode)}/proof?phone=${encodeURIComponent(
        phone
      )}&file=${encodeURIComponent(filename)}`;
    }
    return url;
  };

  const openUpload = (kind: 'DP' | 'SETTLEMENT') => {
    setUploadKind(kind);
    setFile(null);
    setNote('');
    setNotice('');
    setError('');
  };

  const submitProof = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!uploadKind || !file) {
      setError('Pilih berkas bukti transfer terlebih dahulu.');
      return;
    }
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      const form = new FormData();
      form.append('phone', phone);
      form.append('kind', uploadKind);
      form.append('note', note);
      form.append('file', file);
      const res = await fetch(`/api/v1/bookings/${encodeURIComponent(bookingCode)}/public`, {
        method: 'POST',
        body: form,
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Gagal mengunggah bukti.');
      setNotice(data.message);
      setUploadKind(null);
      await load(phone);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const dp = booking?.installments.find((row) => row.kind === 'DP');
  const settlement = booking?.installments.find((row) => row.kind === 'SETTLEMENT');
  const fullyPaid = booking ? booking.remainingAmount <= 0 : false;

  return (
    <section className="mx-auto w-full max-w-5xl px-4 pb-20 pt-10 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#0B8A66]">Rincian Booking</p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#0A1A2F] sm:text-3xl">
            DP &amp; Pelunasan
          </h1>
          <p className="mt-1 text-sm text-[#5C6B7F]">
            Kode booking <span className="font-mono font-semibold text-[#0A1A2F]">{bookingCode}</span>
          </p>
        </div>
        <Link
          href="/jadwal-tarif"
          className="inline-flex items-center gap-2 rounded-full border border-[#DCE5EE] bg-white px-4 py-2 text-sm font-semibold text-[#0A1A2F] hover:border-[#12B886]"
        >
          <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          Booking lain
        </Link>
      </div>

      {!booking && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void load(phoneInput);
          }}
          className="rounded-2xl border border-[#E5ECF3] bg-white p-6 shadow-[0_20px_50px_rgba(10,26,47,0.08)] sm:p-8"
        >
          <h2 className="text-lg font-bold text-[#0A1A2F]">Buka rincian booking</h2>
          <p className="mt-1 text-sm text-[#5C6B7F]">
            Masukkan nomor WhatsApp yang dipakai saat booking untuk melihat tagihan dan mengunggah bukti transfer.
          </p>
          <label className="mt-5 block text-[13px] font-semibold text-[#3E4F63]">
            Nomor WhatsApp
            <input
              type="tel"
              inputMode="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="08xx xxxx xxxx"
              required
              className="mt-2 w-full rounded-xl border border-[#DCE5EE] bg-white px-4 py-3.5 text-[#0A1A2F] placeholder:text-[#9AA8B8] focus:border-[#12B886] focus:outline-none focus:ring-2 focus:ring-[#12B886]/25"
            />
          </label>
          <button
            type="submit"
            disabled={loading}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#0B8A66] px-6 py-3.5 font-semibold text-white hover:bg-[#096F53] disabled:opacity-60"
          >
            {loading ? 'Memeriksa…' : 'Buka Rincian'}
          </button>
          {error && <p className="mt-4 rounded-xl border border-[#FECDCA] bg-[#FEF3F2] p-3 text-sm text-[#B42318]">{error}</p>}
        </form>
      )}

      {booking && (
        <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="space-y-5">
            <div className="overflow-hidden rounded-2xl border border-[#E5ECF3] bg-white shadow-[0_18px_45px_rgba(10,26,47,0.06)]">
              <div className="bg-[#0A1A2F] px-6 py-5 text-white">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/60">Pemesan</p>
                    <h2 className="mt-1 text-lg font-bold">{booking.customerName}</h2>
                    <p className="text-sm text-white/70">{booking.customerPhoneMasked}</p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wide ${
                      fullyPaid ? 'bg-emerald-400/20 text-emerald-200' : 'bg-amber-300/20 text-amber-200'
                    }`}
                  >
                    {fullyPaid ? 'Lunas' : 'Belum lunas'}
                  </span>
                </div>
              </div>
              <div className="grid gap-4 px-6 py-5 sm:grid-cols-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#9AA8B8]">Lapangan</p>
                  <p className="mt-1 font-semibold text-[#0A1A2F]">{booking.fieldName}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#9AA8B8]">Tanggal</p>
                  <p className="mt-1 font-semibold text-[#0A1A2F]">{formatDate(booking.bookingDate)}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#9AA8B8]">Jam</p>
                  <p className="mt-1 font-semibold text-[#0A1A2F]">
                    {pad(booking.startHour)}:00 – {pad(booking.endHour)}:00 WIB
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#9AA8B8]">Total</p>
                  <p className="mt-1 font-semibold text-[#0A1A2F]">{rupiah(booking.totalAmount)}</p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E5ECF3] bg-white p-5 sm:p-6">
              <h3 className="text-base font-bold text-[#0A1A2F]">Tahap pembayaran</h3>
              <div className="mt-4 space-y-3">
                {booking.installments.map((row) => {
                  const canUpload =
                    row.status !== 'VERIFIED' &&
                    row.status !== 'VOID' &&
                    (row.kind === 'DP' || dp?.status === 'VERIFIED');
                  return (
                    <div key={row.id} className="rounded-xl border border-[#E5ECF3] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-[#0A1A2F]">
                            {row.kind === 'DP' ? 'DP (uang muka)' : 'Pelunasan'}
                          </p>
                          <p className="text-[12px] text-[#5C6B7F]">{rupiah(row.amount)}</p>
                        </div>
                        <span
                          className={`rounded-full border px-3 py-1 text-[11px] font-bold ${
                            statusTone[row.status] ?? statusTone.PENDING
                          }`}
                        >
                          {statusLabel[row.status] ?? row.status}
                        </span>
                      </div>
                      {row.note && <p className="mt-2 text-[12px] text-[#5C6B7F]">{row.note}</p>}
                      {row.proofUrl && (
                        <a
                          href={proofSrc(row.proofUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-[#0B8A66] hover:underline"
                        >
                          <span className="material-symbols-outlined text-[16px]">receipt_long</span>
                          Lihat bukti terunggah
                        </a>
                      )}
                      {canUpload && (
                        <button
                          type="button"
                          onClick={() => openUpload(row.kind)}
                          className="mt-3 inline-flex items-center gap-2 rounded-full bg-[#0B8A66] px-4 py-2 text-[12px] font-semibold text-white hover:bg-[#096F53]"
                        >
                          <span className="material-symbols-outlined text-[16px]">upload</span>
                          Unggah bukti {row.kind === 'DP' ? 'DP' : 'pelunasan'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="mt-4 grid gap-3 rounded-xl bg-[#F7FAF9] p-4 text-sm">
                <div className="flex justify-between text-[#5C6B7F]">
                  <span>Sudah terverifikasi</span>
                  <span className="font-semibold text-[#0A1A2F]">{rupiah(booking.verifiedAmount)}</span>
                </div>
                <div className="flex justify-between text-[#5C6B7F]">
                  <span>Sisa tagihan</span>
                  <span className="font-bold text-[#0B8A66]">{rupiah(booking.remainingAmount)}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-5">
            <div className="rounded-2xl border border-[#E5ECF3] bg-white p-5 sm:p-6">
              <h3 className="text-base font-bold text-[#0A1A2F]">Cara pembayaran</h3>
              <p className="mt-1 text-[13px] text-[#5C6B7F]">
                Tim <strong className="text-[#0A1A2F]">{booking.customerName}</strong> dapat membayar DP dan pelunasan
                secara <strong className="text-[#0A1A2F]">tunai di kasir KM7</strong> atau{' '}
                <strong className="text-[#0A1A2F]">transfer ke rekening resmi KM7</strong>.
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#12B886]/30 bg-[#F2FBF7] p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#0B7A5C]">DP</p>
                  <p className="mt-1 text-lg font-extrabold text-[#0A1A2F]">{rupiah(dp?.amount ?? booking.minimumDp)}</p>
                  <p className="mt-1 text-[11px] text-[#5C6B7F]">
                    {dp ? (statusLabel[dp.status] ?? dp.status) : `Minimal DP ${rupiah(booking.minimumDp)}`}
                  </p>
                </div>
                <div className="rounded-xl border border-[#0A1A2F]/15 bg-[#F7FAF9] p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#3E4F63]">Pelunasan</p>
                  <p className="mt-1 text-lg font-extrabold text-[#0A1A2F]">
                    {rupiah(settlement?.amount ?? Math.max(booking.totalAmount - (dp?.amount ?? booking.minimumDp), 0))}
                  </p>
                  <p className="mt-1 text-[11px] text-[#5C6B7F]">
                    {settlement ? (statusLabel[settlement.status] ?? settlement.status) : 'Dibayar setelah DP terverifikasi'}
                  </p>
                </div>
              </div>
              <ol className="mt-4 space-y-3 text-[13px] leading-relaxed text-[#5C6B7F]">
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E8F7F1] text-[11px] font-bold text-[#0B8A66]">1</span>
                  Bayar <strong className="text-[#0A1A2F]">DP</strong> minimal <strong className="text-[#0A1A2F]">{rupiah(booking.minimumDp)}</strong> secara tunai atau transfer.
                </li>
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E8F7F1] text-[11px] font-bold text-[#0B8A66]">2</span>
                  Unggah foto bukti pembayaran <strong className="text-[#0A1A2F]">DP</strong>. Admin memverifikasi manual.
                </li>
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E8F7F1] text-[11px] font-bold text-[#0B8A66]">3</span>
                  Setelah DP terverifikasi, bayar dan unggah bukti <strong className="text-[#0A1A2F]">pelunasan</strong> sebelum bermain.
                </li>
              </ol>
              <a
                href={waLink(`Halo Admin KM7, saya ingin konfirmasi pembayaran booking ${booking.bookingCode}.`)}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full border border-[#12B886]/40 bg-[#E8F7F1] px-4 py-3 text-sm font-semibold text-[#0B7A5C] hover:bg-[#DDF3EB]"
              >
                <span className="material-symbols-outlined text-[18px]">chat</span>
                Hubungi Admin via WhatsApp
              </a>
              <p className="mt-3 text-[11px] leading-relaxed text-[#9AA8B8]">
                Rekening tujuan hanya diberikan oleh admin resmi {BRAND.name}. Jangan transfer ke nomor pribadi yang tidak dikenal.
              </p>
            </div>

            {uploadKind && (
              <form
                onSubmit={submitProof}
                className="rounded-2xl border border-[#12B886]/40 bg-white p-5 shadow-[0_18px_45px_rgba(10,26,47,0.08)] sm:p-6"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-[#0A1A2F]">
                    Unggah bukti {uploadKind === 'DP' ? 'DP' : 'pelunasan'}
                  </h3>
                  <button type="button" onClick={() => setUploadKind(null)} className="text-[#9AA8B8] hover:text-[#0A1A2F]">
                    <span className="material-symbols-outlined">close</span>
                  </button>
                </div>
                <label className="mt-4 block text-[13px] font-semibold text-[#3E4F63]">
                  Foto bukti transfer
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                    className="mt-2 block w-full rounded-xl border border-[#DCE5EE] bg-white px-3 py-2.5 text-sm text-[#0A1A2F] file:mr-3 file:rounded-full file:border-0 file:bg-[#E8F7F1] file:px-4 file:py-2 file:text-sm file:font-semibold file:text-[#0B7A5C]"
                    required
                  />
                </label>
                <label className="mt-3 block text-[13px] font-semibold text-[#3E4F63]">
                  Catatan (opsional)
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    rows={2}
                    placeholder="cth. transfer BCA a.n. Budi"
                    className="mt-2 w-full rounded-xl border border-[#DCE5EE] bg-white px-4 py-3 text-sm text-[#0A1A2F] placeholder:text-[#9AA8B8] focus:border-[#12B886] focus:outline-none focus:ring-2 focus:ring-[#12B886]/25"
                  />
                </label>
                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#0B8A66] px-5 py-3 text-sm font-semibold text-white hover:bg-[#096F53] disabled:opacity-60"
                >
                  {submitting ? 'Mengunggah…' : 'Kirim Bukti'}
                </button>
              </form>
            )}

            {notice && (
              <p className="rounded-xl border border-[#12B886]/30 bg-[#E8F7F1] p-4 text-sm text-[#0B7A5C]">{notice}</p>
            )}
            {error && (
              <p className="rounded-xl border border-[#FECDCA] bg-[#FEF3F2] p-4 text-sm text-[#B42318]">{error}</p>
            )}
          </div>
        </div>
      )}

      {loading && !booking && (
        <p className="mt-4 text-sm text-[#5C6B7F]">Memuat rincian booking…</p>
      )}
    </section>
  );
}
