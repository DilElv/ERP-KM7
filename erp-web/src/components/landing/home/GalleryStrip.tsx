import { GALLERY } from '@/lib/landing-data';
import { Reveal } from '../Reveal';
import { SectionHeading } from '../SectionHeading';

/** Galeri & aktivitas — tiga kartu foto dengan keterangan (tema terang). */
export function GalleryStrip() {
  return (
    <section className="bg-white py-14 md:py-20">
      <div className="mx-auto max-w-[1200px] px-4 lg:px-6">
        <SectionHeading
          center
          icon="photo_library"
          eyebrow="Galeri & Aktivitas"
          title={
            <>
              Lihat <span className="text-[#0B8A66]">Suasana</span> Lapangan Kami
            </>
          }
          sub="Dua lapangan dengan karakter berbeda, siap untuk sparing, latihan, maupun turnamen komunitas."
        />

        <div className="mt-10 grid gap-4 sm:grid-cols-3">
          {GALLERY.map((g, i) => (
            <Reveal key={g.title} delay={i * 0.08}>
              <figure className="group overflow-hidden rounded-2xl border border-[#E4EBF2] bg-white transition-shadow hover:shadow-[0_18px_40px_rgba(10,26,47,0.10)]">
                <div className="overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={g.image}
                    alt={g.title}
                    className="h-52 w-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                </div>
                <figcaption className="p-5">
                  <p className="text-sm font-bold text-[#0A1A2F]">{g.title}</p>
                  <p className="mt-0.5 text-xs text-[#5C6B7F]">{g.sub}</p>
                </figcaption>
              </figure>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
