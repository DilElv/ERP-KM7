import Link from 'next/link';
import { CONTACT_WA } from '@/lib/landing-data';

/** Banner ajakan booking sebelum footer. */
export function CtaBand() {
  return (
    <section className="bg-white pb-16 md:pb-20">
      <div className="mx-auto max-w-[1200px] px-4 lg:px-6">
        <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#0B8A66] via-[#0E9E73] to-[#12B886] p-8 sm:p-12">
          <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-10 h-64 w-64 rounded-full bg-black/10 blur-2xl" />

          <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="max-w-xl">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/75">
                Jangan ketinggalan
              </p>
              <h2 className="mt-2 text-[28px] font-extrabold leading-[1.15] tracking-tight text-white sm:text-4xl">
                Amankan Jam Main Tim Anda
              </h2>
              <p className="mt-3 text-[14px] leading-relaxed text-white/85">
                Cek ketersediaan slot real-time, lihat estimasi biaya, lalu lanjutkan ke pembayaran.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/jadwal-tarif"
                className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3.5 text-sm font-bold text-[#0A1A2F] transition-transform hover:-translate-y-0.5"
              >
                <span className="material-symbols-outlined text-[19px]">event_available</span>
                Booking Sekarang
              </Link>
              <a
                href={CONTACT_WA}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-white/40 px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
              >
                <span className="material-symbols-outlined text-[19px]">chat</span>
                Tanya Admin
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
