import { FIELD_CARDS, SUPPORT_FACILITIES } from '@/lib/landing-data';
import { Reveal } from './Reveal';
import { SectionHeading } from './SectionHeading';

const BADGE: Record<string, string> = {
  secondary: 'bg-[#0B8A66] text-white',
  primary: 'bg-[#0A1A2F] text-white',
};

const ICON_TILE: Record<string, string> = {
  primary: 'bg-[#E8F0FE] text-[#1A56C4]',
  secondary: 'bg-[#E8F7F1] text-[#0B8A66]',
  tertiary: 'bg-[#FFF1E6] text-[#B4581C]',
};

/** Section "Fasilitas & Lapangan" + fasilitas pendukung. */
export function Facilities() {
  return (
    <section id="fasilitas-lapangan" className="w-full bg-[#F5F8FA] py-16 md:py-24">
      <div className="mx-auto max-w-[1200px] px-4 lg:px-6">
        <Reveal>
          <SectionHeading
            tone="light"
            icon="stadium"
            eyebrow="Fasilitas & Lapangan"
            title={
              <>
                Lapangan Berstandar Tinggi untuk{' '}
                <span className="text-[#0B8A66]">Setiap Permainan</span>
              </>
            }
            sub="KM7 menyediakan beberapa lapangan minisoccer dengan ukuran standar, dilengkapi jaring pengaman, gawang besi kokoh, dan garis lapangan yang selalu terjaga rapi."
          />
        </Reveal>

        <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {FIELD_CARDS.map((f, i) => (
            <Reveal key={f.label} delay={i * 0.1} className="h-full">
              <div className="group h-full overflow-hidden rounded-2xl border border-[#E5ECF3] bg-white transition-shadow hover:shadow-[0_24px_50px_rgba(10,26,47,0.12)]">
                <div className="relative h-[240px] overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={f.image}
                    alt={`${f.label} KM7 Minisoccer`}
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                  <span
                    className={`absolute left-4 top-4 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${BADGE[f.tone]}`}
                  >
                    {f.label}
                  </span>
                </div>

                <div className="space-y-4 p-6">
                  <h3 className="text-lg font-bold text-[#0A1A2F]">{f.name}</h3>

                  <div className="flex flex-wrap gap-2">
                    {f.tags.map((t) => (
                      <span
                        key={t.text}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F7F1] px-3 py-1 text-[11px] font-medium text-[#0B7A5C]"
                      >
                        <span className="material-symbols-outlined text-[14px]">{t.icon}</span>
                        {t.text}
                      </span>
                    ))}
                  </div>

                  <p className="text-[13px] leading-relaxed text-[#5C6B7F]">{f.text}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>

        <div className="mt-12 grid grid-cols-2 gap-4 md:grid-cols-4">
          {SUPPORT_FACILITIES.map((s, i) => (
            <Reveal key={s.title} delay={i * 0.06} className="h-full">
              <div className="flex h-full flex-col items-center space-y-3 rounded-2xl border border-[#E5ECF3] bg-white p-6 text-center transition-colors hover:border-[#12B886]/40">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${ICON_TILE[s.tone]}`}
                >
                  <span className="material-symbols-outlined text-[22px]">{s.icon}</span>
                </div>
                <span className="text-sm font-bold text-[#0A1A2F]">{s.title}</span>
                <span className="text-[12px] text-[#5C6B7F]">{s.text}</span>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
