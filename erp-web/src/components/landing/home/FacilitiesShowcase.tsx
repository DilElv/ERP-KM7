import { FIELD_CARDS, HERO, HOME_FACILITY_HIGHLIGHTS } from '@/lib/landing-data';
import { Reveal } from '../Reveal';
import type { LandingMediaItem } from '@/lib/landing-cms';

/**
 * Blok fasilitas: kartu abu sangat muda berisi sorotan + mosaik foto.
 * Tema terang supaya halaman terasa bersih.
 */
export function FacilitiesShowcase({ media = [] }: { media?: LandingMediaItem[] }) {
  const photos = media.length > 0 ? media : [
    { id: 'fallback-hero', imageUrl: HERO.image, altText: 'Arena KM7 Minisoccer', title: '', subtitle: null, section: 'FACILITY' as const, sortOrder: 0, isActive: true },
    { id: 'fallback-a', imageUrl: FIELD_CARDS[0].image, altText: 'Lapangan utama KM7 Minisoccer', title: '', subtitle: null, section: 'FACILITY' as const, sortOrder: 1, isActive: true },
    { id: 'fallback-b', imageUrl: FIELD_CARDS[1].image, altText: 'Lapangan serbaguna KM7 Minisoccer', title: '', subtitle: null, section: 'FACILITY' as const, sortOrder: 2, isActive: true },
  ];
  return (
    <section id="tentang" className="relative scroll-mt-20 bg-white py-16 md:py-24">
      <div className="mx-auto max-w-[1240px] px-4 lg:px-6">
        <Reveal>
        <div className="rounded-[30px] border border-[#E1E8DD] bg-[#EEF1EA] p-6 sm:p-10 lg:p-12">
          <div className="grid gap-10 lg:grid-cols-[1.05fr_1fr] lg:items-center">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-[#42834B]/20 bg-white px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#35713E]">
                <span className="material-symbols-outlined text-[15px] leading-none">stadium</span>
                <span>Fasilitas</span>
              </span>

              <h2 className="mt-5 text-[31px] font-extrabold leading-[1.1] tracking-[-0.04em] text-[#252924] sm:text-[44px]">
                Tentang KM7 dan Fasilitas untuk <span className="text-[#42834B]">Bermain Nyaman</span>
              </h2>
              <p className="mt-4 text-[15px] leading-relaxed text-[#667066]">
                Dua lapangan dengan rumput sintetis premium, pencahayaan stadion, dan
                fasilitas pemain yang lengkap — dikelola oleh PT Manasya Anugerah Sejahtera.
              </p>

              <div id="fasilitas" className="mt-7 grid scroll-mt-24 gap-4 sm:grid-cols-2">
                {HOME_FACILITY_HIGHLIGHTS.map((f) => (
                  <div key={f.title} className="flex gap-3 rounded-2xl p-1 transition hover:bg-white/55">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#42834B] shadow-sm">
                      <span className="material-symbols-outlined text-[19px]">{f.icon}</span>
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[#252924]">{f.title}</p>
                      <p className="mt-1 text-[13px] leading-relaxed text-[#667066]">{f.text}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2 overflow-hidden rounded-2xl bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photos[0]?.imageUrl || HERO.image}
                  alt={photos[0]?.altText || photos[0]?.title || 'Arena KM7 Minisoccer'}
                  loading="lazy"
                  className="h-44 w-full object-cover transition-transform duration-500 hover:scale-[1.03] sm:h-56"
                />
              </div>
              <div className="overflow-hidden rounded-2xl bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photos[1]?.imageUrl || FIELD_CARDS[0].image}
                  alt={photos[1]?.altText || photos[1]?.title || 'Lapangan utama KM7 Minisoccer'}
                  loading="lazy"
                  className="h-32 w-full object-cover transition-transform duration-500 hover:scale-[1.03] sm:h-40"
                />
              </div>
              <div className="overflow-hidden rounded-2xl bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photos[2]?.imageUrl || FIELD_CARDS[1].image}
                  alt={photos[2]?.altText || photos[2]?.title || 'Lapangan serbaguna KM7 Minisoccer'}
                  loading="lazy"
                  className="h-32 w-full object-cover transition-transform duration-500 hover:scale-[1.03] sm:h-40"
                />
              </div>
            </div>
          </div>
        </div>
        </Reveal>
      </div>
    </section>
  );
}
