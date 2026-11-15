'use client';

import Link from 'next/link';
import { QuickSchedulePanel } from './QuickSchedulePanel';
import { Reveal } from './Reveal';
import { isSafeCmsUrl } from '@/lib/cms/url';

export interface HeroViewContent {
  badge?: string;
  title?: string;
  highlight?: string;
  description?: string;
  imageUrl?: string;
  ctaLabel?: string;
  ctaHref?: string;
}

function HeroCta({ href, className, children }: { href: string; className: string; children: React.ReactNode }) {
  if (!isSafeCmsUrl(href)) return null;
  if (href.startsWith('https://')) {
    return <a href={href} target="_blank" rel="noopener noreferrer" className={className}>{children}</a>;
  }
  return <Link href={href} className={className}>{children}</Link>;
}

/** Hero editorial KM7 yang dipakai landing publik maupun live preview CMS. */
export function HeroView({ content = {}, preview = false }: { content?: HeroViewContent; preview?: boolean }) {
  const rawTitle = content.title?.trim();
  const titleLines = rawTitle ? rawTitle.split(/\r?\n/).slice(0, 3) : ['More than'];
  const accent = content.highlight?.trim() || (titleLines.length > 1 ? titleLines.pop() || '' : 'a game.');
  const description = content.description?.trim() || 'Main lebih nyaman di arena minisoccer KM7. Pilih lapangan, tentukan waktumu, dan booking slot secara langsung.';
  const badge = content.badge?.trim() || 'KM7 MINISOCCER · SERPONG';
  const imageUrl = content.imageUrl?.trim() || '/background.jpg';
  const ctaLabel = content.ctaLabel?.trim() || 'Booking lapangan';
  const ctaHref = content.ctaHref?.trim() || '/#cek-jadwal';

  return (
    <section id="beranda" className="relative overflow-hidden bg-[#F1F4EF] px-0 pb-12 pt-0 sm:px-4 sm:pt-4 lg:px-6">
      <div className="relative isolate overflow-hidden rounded-b-[30px] bg-[#062218] text-white sm:rounded-[34px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={imageUrl} alt="Lapangan KM7 Minisoccer" fetchPriority="high" className="absolute inset-0 -z-30 h-full w-full object-cover object-center" />
        <div className="absolute inset-0 -z-20 bg-[#03170E]/65" />
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_75%_28%,rgba(99,190,120,0.24),transparent_28%),linear-gradient(90deg,rgba(3,20,13,0.96)_0%,rgba(3,20,13,0.72)_48%,rgba(3,20,13,0.28)_100%)]" />

        <div className={`mx-auto max-w-[1360px] px-5 pb-10 sm:px-8 sm:pb-14 lg:px-12 lg:pb-20 ${preview ? 'pt-16 lg:pt-20' : 'pt-28 lg:pt-36'}`}>
          <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_370px] lg:gap-16">
            <div className="max-w-3xl">
              <Reveal>
                <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/[0.08] px-3.5 py-2 text-[10px] font-extrabold uppercase tracking-[0.18em] text-white/90 backdrop-blur-sm">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#B4E884] shadow-[0_0_12px_#B4E884]" />
                  {badge}
                </span>
              </Reveal>
              <Reveal delay={0.08}>
                <h1 className="mt-7 max-w-3xl text-[47px] font-black uppercase leading-[0.88] tracking-[-0.065em] text-white sm:text-[76px] lg:text-[96px]">
                  {titleLines.map((line, index) => <span key={`${line}-${index}`} className="block">{line}</span>)}
                  {accent && <span className="block text-[#B4E884]">{accent}</span>}
                </h1>
              </Reveal>
              <Reveal delay={0.14}>
                <p className="mt-7 max-w-md text-[15px] leading-relaxed text-white/75 sm:text-[17px]">{description}</p>
              </Reveal>
              <Reveal delay={0.2} className="mt-8 flex flex-wrap gap-3">
                <HeroCta href={ctaHref} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#B4E884] px-5 py-3 text-sm font-extrabold text-[#10231B] transition hover:-translate-y-0.5 hover:bg-[#C9F5A2] hover:shadow-[0_14px_32px_rgba(180,232,132,0.25)]">
                  {ctaLabel} <span className="material-symbols-outlined text-[18px]">arrow_outward</span>
                </HeroCta>
                <Link href="#fasilitas" className="inline-flex min-h-12 items-center gap-2 rounded-full border border-white/30 bg-white/[0.06] px-5 py-3 text-sm font-bold text-white transition hover:border-white/60 hover:bg-white/[0.12]">
                  Lihat fasilitas <span className="material-symbols-outlined text-[18px]">play_circle</span>
                </Link>
              </Reveal>
            </div>

            <Reveal delay={0.14} className="lg:pt-4">
              <aside id="cek-jadwal" className="rounded-[26px] bg-white p-5 text-[#10231B] shadow-[0_25px_70px_rgba(0,0,0,0.28)] sm:p-6">
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#087A59]">Booking sekarang</p>
                    <h2 className="mt-1 text-2xl font-extrabold tracking-[-0.04em]">Booking Lapangan</h2>
                  </div>
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E8F7F1] text-[#087A59]"><span className="material-symbols-outlined">calendar_month</span></span>
                </div>
                <QuickSchedulePanel />
              </aside>
            </Reveal>
          </div>
          <div className="mt-12 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-white/55">
            <span className="h-1.5 w-8 rounded-full bg-[#B4E884]" /><span className="h-1.5 w-1.5 rounded-full bg-white/45" /><span className="h-1.5 w-1.5 rounded-full bg-white/45" />
            Main lebih siap · booking lebih mudah
          </div>
        </div>
      </div>
    </section>
  );
}
