import Link from 'next/link';
import { BOOKING_STEPS } from '@/lib/landing-data';
import { Reveal } from '../Reveal';

/** Empat langkah booking (kartu terang + garis penghubung). */
export function HowToBook() {
  return (
    <section className="bg-white py-14 md:py-20">
      <div className="mx-auto max-w-[1200px] px-4 lg:px-6">
        <div className="rounded-[28px] border border-[#E4EBF2] bg-[#F6F8F7] p-6 sm:p-10">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-[#12B886]/25 bg-white px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#0B7A5C]">
                <span className="material-symbols-outlined text-[15px] leading-none">route</span>
                <span>Cara Booking</span>
              </span>
              <h2 className="mt-4 text-[26px] font-extrabold leading-[1.15] tracking-tight text-[#0A1A2F] sm:text-[34px]">
                Empat Langkah, <span className="text-[#0B8A66]">Lapangan Siap</span> Dipakai
              </h2>
            </div>

            <Link
              href="/jadwal-tarif"
              className="inline-flex shrink-0 items-center gap-2 rounded-full border border-[#DCE5EE] bg-white px-5 py-3 text-sm font-semibold text-[#0A1A2F] transition-colors hover:border-[#0B8A66]/40 hover:text-[#0B8A66]"
            >
              Mulai booking
              <span className="material-symbols-outlined text-[18px]">arrow_outward</span>
            </Link>
          </div>

          <div className="relative mt-9">
            <span className="pointer-events-none absolute left-[12%] right-[12%] top-5 hidden border-t border-dashed border-[#CBD6E2] lg:block" />

            <ol className="relative grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {BOOKING_STEPS.map((step, i) => (
                <Reveal key={step.title} delay={i * 0.07}>
                  <li className="flex flex-col items-start">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#12B886]/40 bg-white text-sm font-extrabold text-[#0B8A66]">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <h3 className="mt-4 text-sm font-bold text-[#0A1A2F]">{step.title}</h3>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-[#5C6B7F]">{step.text}</p>
                  </li>
                </Reveal>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
