import Link from 'next/link';
import { HERO } from '@/lib/landing-data';
import { QuickSchedulePanel } from './QuickSchedulePanel';
import { Reveal } from './Reveal';
import type { LandingCmsData } from '@/lib/landing-cms';

/** Hero dengan fokus langsung ke nilai arena dan konversi booking. */
export function Hero({ cms }: { cms?: LandingCmsData }) {
  const badge = cms?.heroBadge || HERO.badge;
  const title = cms?.heroTitle || 'Main lebih siap.\nBooking lebih mudah.';
  const description =
    cms?.heroDescription ||
    'Dua pilihan lapangan untuk sparing, latihan, dan pertandingan komunitas di Serpong Utara. Tentukan waktu mainmu, lalu cek slot secara langsung.';
  return (
    <section id="beranda" className="relative isolate overflow-hidden bg-[#071B15] pb-10 pt-24 text-white sm:pb-14 md:pt-32">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={cms?.heroImageUrl || '/background.jpg'} alt="Lapangan KM7 Minisoccer pada malam hari" fetchPriority="high" className="absolute inset-0 -z-30 h-full w-full object-cover object-center" />
       <div className="absolute inset-0 -z-20 bg-[#061610]/60" />
       <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_78%_22%,rgba(16,185,129,0.24),transparent_28%),linear-gradient(90deg,rgba(5,20,15,0.94)_0%,rgba(5,20,15,0.68)_52%,rgba(5,20,15,0.16)_100%)]" />
      <div className="pointer-events-none absolute -right-20 top-20 -z-10 h-72 w-72 rounded-full border border-white/10" />
      <div className="pointer-events-none absolute -right-8 top-32 -z-10 h-52 w-52 rounded-full border border-white/[0.07]" />

       <div className="mx-auto max-w-[1320px] px-4 lg:px-6">
        <div className="grid min-h-[560px] items-end gap-8 pb-10 pt-12 lg:grid-cols-[minmax(0,1fr)_330px] lg:items-center lg:pb-20 lg:pt-20">
          <div className="max-w-3xl">
            <Reveal>
               <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/[0.09] px-3.5 py-2 text-[10px] font-extrabold uppercase tracking-[0.17em] text-white/90 backdrop-blur-sm">
                 <span className="h-1.5 w-1.5 rounded-full bg-[#6EE7B7] shadow-[0_0_12px_#6EE7B7]" />
                {badge}
              </span>
            </Reveal>
            <Reveal delay={0.08}>
              <h1 className="mt-6 max-w-3xl whitespace-pre-line text-[43px] font-extrabold leading-[0.98] tracking-[-0.055em] text-white sm:text-[62px] lg:text-[78px]">
                {title.split('\n').map((line, index) => (
                   <span key={`${line}-${index}`} className={index === 1 ? 'block text-[#8CF1C2]' : 'block'}>{line}</span>
                ))}
              </h1>
            </Reveal>
            <Reveal delay={0.16}>
              <p className="mt-6 max-w-xl text-[15px] leading-relaxed text-white/78 sm:text-[17px]">
                {description}
              </p>
            </Reveal>
            <Reveal delay={0.22} className="mt-8 flex flex-wrap gap-3">
               <Link href="#cek-jadwal" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#7CF0B2] px-5 py-3 text-sm font-extrabold text-[#062016] transition duration-200 hover:-translate-y-0.5 hover:bg-[#9AF5C6] hover:shadow-[0_14px_32px_rgba(124,240,178,0.25)] focus:outline-none focus:ring-4 focus:ring-[#7CF0B2]/35">
                Cek Jadwal &amp; Booking
                <span className="material-symbols-outlined text-[19px]">arrow_outward</span>
              </Link>
              <Link href="#lapangan" className="inline-flex min-h-12 items-center gap-2 rounded-full border border-white/25 bg-white/[0.06] px-5 py-3 text-sm font-bold text-white transition hover:border-white/45 hover:bg-white/[0.12] focus:outline-none focus:ring-4 focus:ring-white/20">
                Lihat Lapangan
                <span className="material-symbols-outlined text-[18px]">stadium</span>
              </Link>
            </Reveal>
          </div>

          <Reveal delay={0.18} className="self-end lg:mb-2">
             <aside className="rounded-[24px] border border-white/30 bg-white/[0.96] p-5 text-[#10231B] shadow-[0_24px_65px_rgba(0,0,0,0.28)] backdrop-blur-md">
              <div className="flex items-start gap-3">
                 <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E8F7F1] text-[#0B8A66]">
                  <span className="material-symbols-outlined">stadium</span>
                </span>
                <div>
                  <p className="text-base font-extrabold tracking-tight">Pilih arena yang sesuai</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#627063]">Lapangan A untuk format 7v7, Lapangan B untuk 5v5 atau 6v6.</p>
                </div>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-2 border-t border-[#DDE5DA] pt-4 text-xs">
                <span className="rounded-xl bg-white px-3 py-2.5 font-bold text-[#3E513F]">A · 25×15m</span>
                <span className="rounded-xl bg-white px-3 py-2.5 font-bold text-[#3E513F]">B · 20×13m</span>
              </div>
            </aside>
          </Reveal>
        </div>

        <Reveal delay={0.28} className="scroll-mt-24 pb-2" >
          <div id="cek-jadwal">
            <QuickSchedulePanel />
          </div>
        </Reveal>
      </div>
    </section>
  );
}
