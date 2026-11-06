'use client';

import { useState } from 'react';

/**
 * Form kirim ulasan (publik).
 *
 * Ulasan tidak langsung tampil: masuk antrean verifikasi admin.
 * PRD v2 §4 — tidak ada testimoni/rating yang dibuat otomatis.
 */
export function ReviewForm() {
  const [nama, setNama] = useState('');
  const [telepon, setTelepon] = useState('');
  const [bookingCode, setBookingCode] = useState('');
  const [rating, setRating] = useState(5);
  const [komentar, setKomentar] = useState('');
  const [website, setWebsite] = useState(''); // honeypot
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setMessage(null);

    try {
      const res = await fetch('/api/v1/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nama, telepon, bookingCode, rating, komentar, website }),
      });
      const data = await res.json();
      setMessage({ ok: Boolean(data.success), text: data.message ?? 'Terjadi kesalahan.' });

      if (data.success) {
        setNama('');
        setTelepon('');
        setBookingCode('');
        setRating(5);
        setKomentar('');
      }
    } catch (err: any) {
      setMessage({ ok: false, text: `Gagal mengirim: ${err.message}` });
    } finally {
      setSending(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      className="rounded-[28px] border border-[#E4EBF2] bg-white p-6 shadow-[0_18px_44px_rgba(10,26,47,0.06)] sm:p-8"
    >
      <h3 className="text-lg font-bold text-[#0A1A2F]">Tulis Ulasan</h3>
      <p className="mt-1 text-[13px] leading-relaxed text-[#5C6B7F]">
        Ulasan akan tampil setelah diverifikasi admin. Sertakan kode booking agar ulasan
        ditandai sebagai pelanggan terverifikasi.
      </p>

      <div className="mt-5">
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0B7A5C]">
          Rating
        </span>
        <div className="mt-1.5 flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setRating(n)}
              aria-label={`${n} bintang`}
              aria-pressed={rating === n}
              className="p-0.5"
            >
              <span
                className={`material-symbols-outlined text-[28px] leading-none transition-colors ${
                  n <= rating ? 'text-[#F5A524]' : 'text-[#C9D6E3]'
                }`}
              >
                {n <= rating ? 'star' : 'star_border'}
              </span>
            </button>
          ))}
          <span className="ml-2 text-xs font-semibold text-[#5C6B7F]">{rating} / 5</span>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-[11px] font-semibold text-[#5C6B7F]">Nama / Tim *</span>
          <input
            value={nama}
            onChange={(e) => setNama(e.target.value)}
            required
            minLength={2}
            maxLength={60}
            placeholder="Contoh: Serpong FC"
            className="mt-1 w-full rounded-xl border border-[#DCE5EE] bg-white px-3.5 py-2.5 text-sm text-[#0A1A2F] outline-none transition-colors focus:border-[#0B8A66]"
          />
        </label>
        <label className="block">
          <span className="text-[11px] font-semibold text-[#5C6B7F]">No. WhatsApp (opsional)</span>
          <input
            value={telepon}
            onChange={(e) => setTelepon(e.target.value)}
            inputMode="tel"
            placeholder="081234567890"
            className="mt-1 w-full rounded-xl border border-[#DCE5EE] bg-white px-3.5 py-2.5 text-sm text-[#0A1A2F] outline-none transition-colors focus:border-[#0B8A66]"
          />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-[11px] font-semibold text-[#5C6B7F]">Kode Booking (opsional)</span>
          <input
            value={bookingCode}
            onChange={(e) => setBookingCode(e.target.value)}
            placeholder="KM7-20261026-A1921-XXXX"
            className="mt-1 w-full rounded-xl border border-[#DCE5EE] bg-white px-3.5 py-2.5 font-mono text-sm text-[#0A1A2F] outline-none transition-colors focus:border-[#0B8A66]"
          />
        </label>
      </div>

      <label className="mt-3 block">
        <span className="text-[11px] font-semibold text-[#5C6B7F]">Ulasan *</span>
        <textarea
          value={komentar}
          onChange={(e) => setKomentar(e.target.value)}
          required
          minLength={10}
          maxLength={600}
          rows={4}
          placeholder="Ceritakan pengalaman bermain di KM7 Minisoccer…"
          className="mt-1 w-full resize-y rounded-xl border border-[#DCE5EE] bg-white px-3.5 py-2.5 text-sm text-[#0A1A2F] outline-none transition-colors focus:border-[#0B8A66]"
        />
        <span className="mt-1 block text-right text-[11px] text-[#8C99AA]">
          {komentar.length}/600
        </span>
      </label>

      {/* Honeypot — disembunyikan dari pengguna, diisi bot. */}
      <input
        type="text"
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="pointer-events-none absolute h-0 w-0 opacity-0"
      />

      {message && (
        <p
          className={`mt-3 rounded-xl px-3.5 py-2.5 text-xs font-medium ${
            message.ok ? 'bg-[#E8F7F1] text-[#0B7A5C]' : 'bg-[#FDECEC] text-[#B42318]'
          }`}
        >
          {message.text}
        </p>
      )}

      <button
        type="submit"
        disabled={sending}
        className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#0B8A66] px-6 py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#096F53] disabled:opacity-60"
      >
        <span className="material-symbols-outlined text-[19px]">send</span>
        <span>{sending ? 'Mengirim…' : 'Kirim Ulasan'}</span>
      </button>
    </form>
  );
}
