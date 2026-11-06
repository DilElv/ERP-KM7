import Link from 'next/link';
import { HERO } from '@/lib/landing-data';
import { QuickSchedulePanel } from './QuickSchedulePanel';

/**
 * Hero utama — tema terang.
 *
 * Teks di kiri, foto arena dalam kartu di kanan, lalu strip fakta
 * dengan latar abu sangat muda. Navy hanya dipakai untuk teks.
 */
export function Hero() {
  return (
    <section id="beranda" className="relative isolate min-h-[790px] overflow-hidden bg-[#1B271D] pb-12 pt-28 text-white md:min-h-[820px] md:pt-36">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={HERO.image} alt="Suasana lapangan KM7 Minisoccer" fetchPriority="high" className="absolute inset-0 -z-20 h-full w-full object-cover" />
      <div className="absolute inset-0 -z-10 bg-[#102014]/[0.62]" />
      <div className="absolute inset-x-0 bottom-0 -z-10 h-2/3 bg-gradient-to-t from-[#122015]/80 to-transparent" />

      <div className="mx-auto flex max-w-[1240px] flex-col px-4 lg:px-6">
        <div className="grid flex-1 items-center gap-8 pt-12 lg:grid-cols-[1fr_330px] lg:pt-20">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-3 py-1.5 text-[11px] font-semibold tracking-wide backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-[#8ECA86]" />
              KM7 Minisoccer · Serpong Utara
            </span>
            <h1 className="mt-6 max-w-3xl text-[42px] font-extrabold leading-[1.02] tracking-[-0.045em] sm:text-[58px] lg:text-[76px]">
              Lapangan Pilihan untuk Setiap Pertandingan.
            </h1>
            <p className="mt-6 max-w-xl text-[15px] leading-relaxed text-white/78 sm:text-[17px]">
              Arena dua lapangan untuk sparing, latihan, dan pertandingan komunitas. Pilih jadwal yang sesuai, lalu lanjutkan booking dengan mudah.
            </p>
            <Link href="#cek-jadwal" className="mt-8 inline-flex items-center gap-3 rounded-full bg-white px-5 py-3 text-sm font-bold text-[#263027] transition duration-200 hover:bg-[#F2F4EE] focus:outline-none focus:ring-4 focus:ring-white/30">
              Cek Jadwal
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#42834B] text-white"><span className="material-symbols-outlined text-[17px]">arrow_outward</span></span>
            </Link>
          </div>

          <aside className="self-end rounded-[24px] border border-white/25 bg-[#F8F7F2]/95 p-5 text-[#252924] shadow-[0_20px_55px_rgba(0,0,0,0.25)] backdrop-blur-md lg:mb-10">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EAF2E9] text-[#42834B]"><span className="material-symbols-outlined">stadium</span></span>
              <div><p className="text-base font-extrabold">2 Lapangan Minisoccer</p><p className="mt-0.5 text-xs text-[#657065]">Lapangan A dan B</p></div>
            </div>
            <p className="mt-5 text-sm leading-relaxed text-[#596359]">Pilih ukuran lapangan yang sesuai untuk format permainan dan tim Anda.</p>
            <Link href="#lapangan" className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-[#35713E] hover:text-[#285A30]">Lihat lapangan <span className="material-symbols-outlined text-[18px]">arrow_outward</span></Link>
          </aside>
        </div>

        <div id="cek-jadwal" className="scroll-mt-24 pt-12">
          <QuickSchedulePanel />
        </div>
      </div>
    </section>
  );
}
