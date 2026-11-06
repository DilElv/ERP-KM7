import { ABOUT_CARDS, BRAND } from '@/lib/landing-data';
import { Reveal } from './Reveal';
import { SectionHeading } from './SectionHeading';

const ICON_TILE: Record<string, string> = {
  primary: 'bg-[#E8F0FE] text-[#1A56C4]',
  secondary: 'bg-[#E8F7F1] text-[#0B8A66]',
  tertiary: 'bg-[#FFF1E6] text-[#B4581C]',
};

/** Section "Tentang Kami" dengan tiga kartu keunggulan. */
export function About() {
  return (
    <section id="tentang-kami" className="w-full bg-white py-16 md:py-24">
      <div className="mx-auto max-w-[1200px] px-4 lg:px-6">
        <Reveal>
          <SectionHeading
            tone="light"
            icon="verified"
            eyebrow="Tentang KM7 Minisoccer"
            title={
              <>
                Fasilitas Olahraga Modern oleh{' '}
                <span className="text-[#0B8A66]">{BRAND.company}</span>
              </>
            }
            sub="Dikelola secara profesional oleh PT Manasya Anugerah Sejahtera, KM7 Minisoccer hadir di jantung Serpong Utara untuk mewadahi minat komunitas sepak bola dengan lapangan berkualitas. Kami berkomitmen memberikan pengalaman bermain yang aman, nyaman, dan terawat setiap harinya."
          />
        </Reveal>

        <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-3">
          {ABOUT_CARDS.map((card, i) => (
            <Reveal key={card.title} delay={i * 0.08} className="h-full">
              <div className="h-full rounded-2xl border border-[#E5ECF3] bg-[#F7FAF9] p-6 transition-all hover:-translate-y-0.5 hover:border-[#12B886]/40 hover:bg-white hover:shadow-[0_18px_40px_rgba(10,26,47,0.08)]">
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl ${ICON_TILE[card.tone]}`}
                >
                  <span className="material-symbols-outlined text-[23px]">{card.icon}</span>
                </div>
                <h3 className="mt-5 text-base font-bold text-[#0A1A2F]">{card.title}</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-[#5C6B7F]">{card.text}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
