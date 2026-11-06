import Link from 'next/link';
import { ADVANTAGES, ADVANTAGE_FACTS, FIELD_CARDS } from '@/lib/landing-data';
import { Reveal } from '../Reveal';

/** Keunggulan + panel fakta arena (tema terang). */
export function Advantages() {
  return (
    <section className="bg-[#F6F8F7] py-14 md:py-20">
      <div className="mx-auto max-w-[1200px] px-4 lg:px-6">
        <div className="grid gap-12 lg:grid-cols-2 lg:items-center">
          <Reveal>
            <span className="inline-flex items-center gap-2 rounded-full border border-[#12B886]/25 bg-white px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#0B7A5C]">
              <span className="material-symbols-outlined text-[15px] leading-none">verified</span>
              <span>Keunggulan</span>
            </span>

            <h2 className="mt-5 text-[30px] font-extrabold leading-[1.12] tracking-tight text-[#0A1A2F] sm:text-[40px]">
              Lebih dari Sekadar <span className="text-[#0B8A66]">Lapangan</span>
            </h2>

            <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-[#5C6B7F]">
              Kami menyiapkan pengalaman bermain yang lengkap — dari kualitas rumput,
              pencahayaan, sampai fasilitas pemain.
            </p>

            <ul className="mt-7 space-y-3.5">
              {ADVANTAGES.map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E8F7F1] text-[#0B8A66]">
                    <span className="material-symbols-outlined text-[16px]">check</span>
                  </span>
                  <span className="text-[14px] leading-relaxed text-[#2C3E52]">{item}</span>
                </li>
              ))}
            </ul>

            <Link
              href="/fasilitas"
              className="mt-8 inline-flex items-center gap-2 rounded-full bg-[#0B8A66] px-6 py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#096F53]"
            >
              Lihat semua fasilitas
              <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
            </Link>
          </Reveal>

          <Reveal delay={0.12}>
            <div className="grid grid-cols-2 gap-4">
              {ADVANTAGE_FACTS.map((f) => (
                <div
                  key={f.label}
                  className="flex flex-col justify-between rounded-2xl border border-[#E4EBF2] bg-white p-5 sm:p-6"
                >
                  <span className="text-4xl font-extrabold leading-none text-[#0B8A66] sm:text-5xl">
                    {f.value}
                  </span>
                  <div className="mt-6">
                    <p className="text-sm font-bold text-[#0A1A2F]">{f.label}</p>
                    <p className="text-xs text-[#8C99AA]">{f.sub}</p>
                  </div>
                </div>
              ))}

              <div className="relative min-h-[150px] overflow-hidden rounded-2xl border border-[#E4EBF2] bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={FIELD_CARDS[0].image}
                  alt="Lapangan KM7 Minisoccer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0A1A2F]/80 via-transparent to-transparent" />
                <div className="absolute bottom-4 left-5">
                  <p className="text-sm font-bold text-white">KM7 Minisoccer Arena</p>
                  <p className="text-xs text-white/75">Serpong Utara, Tangerang Selatan</p>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
