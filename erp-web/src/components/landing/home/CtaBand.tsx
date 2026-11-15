'use client';

import Link from 'next/link';
import { CONTACT_WA } from '@/lib/landing-data';
import { isSafeCmsUrl } from '@/lib/cms/url';
import { Reveal } from '../Reveal';

function CtaLink({ href, className, children }: { href: string; className: string; children: React.ReactNode }) {
  if (!isSafeCmsUrl(href)) return null;
  if (href.startsWith('https://')) return <a href={href} target="_blank" rel="noopener noreferrer" className={className}>{children}</a>;
  return <Link href={href} className={className}>{children}</Link>;
}

/** Banner ajakan booking sebelum footer. */
export function CtaBand({
  title = 'Tentukan waktu mainmu hari ini.',
  description = 'Tentukan lapangan, tanggal, jam, dan durasi permainan untuk melanjutkan ke form booking.',
  ctaLabel = 'Booking Sekarang',
  ctaHref = '/#cek-jadwal',
  imageUrl = '',
  altText = '',
}: {
  title?: string;
  description?: string;
  ctaLabel?: string;
  ctaHref?: string;
  imageUrl?: string;
  altText?: string;
}) {
  return (
    <section className="bg-white py-16 md:py-24">
      <div className="mx-auto max-w-[1240px] px-4 lg:px-6">
        <Reveal>
          <div className="relative overflow-hidden rounded-[30px] bg-[#183D23] p-7 sm:p-11">
            {imageUrl && (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imageUrl} alt={altText || 'KM7 Minisoccer'} className="absolute inset-0 h-full w-full object-cover opacity-25" />
                <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(24,61,35,0.97),rgba(24,61,35,0.72))]" />
              </>
            )}
            <div className="pointer-events-none absolute -right-16 -top-16 h-72 w-72 rounded-full border border-white/10" />
            <div className="pointer-events-none absolute -right-4 top-4 h-56 w-56 rounded-full bg-[#B4E884]/10 blur-3xl" />
            <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
              <div className="max-w-xl">
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#B4E884]">Booking KM7</p>
                <h2 className="mt-3 text-[30px] font-extrabold leading-[1.08] tracking-[-0.04em] text-white sm:text-4xl">{title}</h2>
                <p className="mt-3 text-[14px] leading-relaxed text-white/85">{description}</p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <CtaLink href={ctaHref} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#B4E884] px-6 py-3.5 text-sm font-extrabold text-[#183D23] transition hover:-translate-y-0.5 hover:bg-[#C7F39E] focus:outline-none focus:ring-4 focus:ring-[#B4E884]/30">
                  <span className="material-symbols-outlined text-[19px]">event_available</span>
                  {ctaLabel}
                </CtaLink>
                <a href={CONTACT_WA} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center gap-2 rounded-full border border-white/35 px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-white/10 focus:outline-none focus:ring-4 focus:ring-white/20">
                  <span className="material-symbols-outlined text-[19px]">chat</span>
                  Tanya Admin
                </a>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
