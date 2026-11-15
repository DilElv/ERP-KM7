'use client';

import Link from 'next/link';
import { BOOKING_STEPS } from '@/lib/landing-data';
import { isSafeCmsUrl } from '@/lib/cms/url';
import { Reveal } from '../Reveal';

export interface BookingStepItem {
  title: string;
  text: string;
}

const DEFAULT_STEPS: BookingStepItem[] = BOOKING_STEPS.map((step) => ({ title: step.title, text: step.text }));

function StepsCta({ href, label }: { href: string; label: string }) {
  if (!isSafeCmsUrl(href)) return null;
  return (
    <Link href={href} className="mt-7 inline-flex min-h-12 items-center gap-2 rounded-full bg-[#B4E884] px-5 py-3 text-sm font-extrabold text-[#183D23] transition hover:-translate-y-0.5 hover:bg-[#C7F39E] focus:outline-none focus:ring-4 focus:ring-[#B4E884]/30">
      {label} <span className="material-symbols-outlined text-[18px]">arrow_outward</span>
    </Link>
  );
}

/** Penjelasan alur booking sebagai product flow, bukan grid kartu generik. */
export function HowToBook({
  items = DEFAULT_STEPS,
  eyebrow = 'Booking Flow',
  title = 'Dari pilih waktu sampai lapangan siap dipakai.',
  description = 'Tentukan detail pertandingan terlebih dahulu. Sistem akan memeriksa slot dan meneruskan proses booking dari data yang dipilih.',
  ctaLabel = 'Mulai Booking',
  ctaHref = '/jadwal-tarif',
}: {
  items?: BookingStepItem[];
  eyebrow?: string;
  title?: string;
  description?: string;
  ctaLabel?: string;
  ctaHref?: string;
}) {
  const visible = items.filter((step) => step.title || step.text);
  if (!visible.length) return null;

  return (
    <section className="overflow-hidden bg-[#102014] py-16 text-white md:py-28">
      <div className="mx-auto max-w-[1240px] px-4 lg:px-6">
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-end">
          <Reveal>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#B4E884]">{eyebrow}</p>
            <h2 className="mt-4 max-w-md text-[40px] font-extrabold leading-[0.98] tracking-[-0.055em] sm:text-[58px]">{title}</h2>
            <p className="mt-5 max-w-md text-[15px] leading-relaxed text-white/68">{description}</p>
            <StepsCta href={ctaHref} label={ctaLabel} />
          </Reveal>

          <ol className="border-t border-white/15">
            {visible.map((step, index) => (
              <Reveal key={`${step.title}-${index}`} delay={index * 0.08}>
                <li className="group grid grid-cols-[52px_1fr_auto] items-center gap-4 border-b border-white/15 py-5 sm:gap-6 sm:py-6">
                  <span className="font-mono text-sm font-bold text-[#B4E884]">{String(index + 1).padStart(2, '0')}</span>
                  <div>
                    <h3 className="text-lg font-extrabold tracking-tight text-white">{step.title}</h3>
                    <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-white/62">{step.text}</p>
                  </div>
                  <span className="material-symbols-outlined text-white/30 transition duration-200 group-hover:translate-x-1 group-hover:text-[#B4E884]">arrow_outward</span>
                </li>
              </Reveal>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
