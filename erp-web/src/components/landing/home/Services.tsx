import Link from 'next/link';
import { SERVICES } from '@/lib/landing-data';
import { Reveal } from '../Reveal';
import { SectionHeading } from '../SectionHeading';

/** Empat kartu layanan unggulan (tema terang). */
export function Services() {
  return (
    <section className="bg-[#F6F8F7] py-14 md:py-20">
      <div className="mx-auto max-w-[1200px] px-4 lg:px-6">
        <SectionHeading
          center
          icon="grid_view"
          eyebrow="Layanan Unggulan"
          title={
            <>
              Layanan <span className="text-[#0B8A66]">Unggulan</span> yang Kami Sediakan
            </>
          }
          sub="Dari cek slot sampai selesai bermain, semua prosesnya dibuat sederhana."
        />

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SERVICES.map((s, i) => (
            <Reveal key={s.title} delay={i * 0.06} className="h-full">
              <div className="group flex h-full flex-col rounded-2xl border border-[#E4EBF2] bg-white p-6 transition-all hover:-translate-y-0.5 hover:border-[#12B886]/40 hover:shadow-[0_18px_40px_rgba(10,26,47,0.08)]">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E8F7F1] text-[#0B8A66]">
                  <span className="material-symbols-outlined text-[23px]">{s.icon}</span>
                </span>
                <h3 className="mt-5 text-base font-bold text-[#0A1A2F]">{s.title}</h3>
                <p className="mt-2 flex-1 text-[13px] leading-relaxed text-[#5C6B7F]">{s.text}</p>
                <Link
                  href="/jadwal-tarif"
                  className="mt-4 inline-flex items-center gap-1 text-[12px] font-bold uppercase tracking-wider text-[#0B8A66]"
                >
                  Selengkapnya
                  <span className="material-symbols-outlined text-[16px] transition-transform group-hover:translate-x-0.5">
                    arrow_forward
                  </span>
                </Link>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
