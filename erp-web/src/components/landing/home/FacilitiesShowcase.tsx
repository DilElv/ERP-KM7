import { FIELD_CARDS, HERO, HOME_FACILITY_HIGHLIGHTS } from '@/lib/landing-data';

/**
 * Blok fasilitas: kartu abu sangat muda berisi sorotan + mosaik foto.
 * Tema terang supaya halaman terasa bersih.
 */
export function FacilitiesShowcase() {
  return (
    <section className="relative bg-white py-14 md:py-20">
      <div className="mx-auto max-w-[1200px] px-4 lg:px-6">
        <div className="rounded-[28px] border border-[#E4EBF2] bg-[#F6F8F7] p-6 sm:p-10 lg:p-12">
          <div className="grid gap-10 lg:grid-cols-[1.05fr_1fr] lg:items-center">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-[#12B886]/25 bg-white px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#0B7A5C]">
                <span className="material-symbols-outlined text-[15px] leading-none">stadium</span>
                <span>Fasilitas</span>
              </span>

              <h2 className="mt-5 text-[28px] font-extrabold leading-[1.12] tracking-tight text-[#0A1A2F] sm:text-[36px]">
                Fasilitas Minisoccer{' '}
                <span className="text-[#0B8A66]">untuk Performa Terbaik</span>
              </h2>

              <p className="mt-4 text-[15px] leading-relaxed text-[#5C6B7F]">
                Dua lapangan dengan rumput sintetis premium, pencahayaan stadion, dan
                fasilitas pemain yang lengkap — dikelola oleh PT Manasya Anugerah Sejahtera.
              </p>

              <div className="mt-7 grid gap-4 sm:grid-cols-2">
                {HOME_FACILITY_HIGHLIGHTS.map((f) => (
                  <div key={f.title} className="flex gap-3">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#0B8A66] shadow-sm">
                      <span className="material-symbols-outlined text-[19px]">{f.icon}</span>
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[#0A1A2F]">{f.title}</p>
                      <p className="mt-1 text-[13px] leading-relaxed text-[#5C6B7F]">{f.text}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2 overflow-hidden rounded-2xl border border-[#E4EBF2] bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={HERO.image}
                  alt="Arena KM7 Minisoccer"
                  className="h-44 w-full object-cover transition-transform duration-700 hover:scale-[1.03] sm:h-56"
                />
              </div>
              <div className="overflow-hidden rounded-2xl border border-[#E4EBF2] bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={FIELD_CARDS[0].image}
                  alt="Lapangan utama KM7 Minisoccer"
                  className="h-32 w-full object-cover transition-transform duration-700 hover:scale-[1.03] sm:h-40"
                />
              </div>
              <div className="overflow-hidden rounded-2xl border border-[#E4EBF2] bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={FIELD_CARDS[1].image}
                  alt="Lapangan serbaguna KM7 Minisoccer"
                  className="h-32 w-full object-cover transition-transform duration-700 hover:scale-[1.03] sm:h-40"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
