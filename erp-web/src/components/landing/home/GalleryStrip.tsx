'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { GALLERY } from '@/lib/landing-data';
import type { LandingMediaItem } from '@/lib/landing-cms';

export function GalleryStrip({
  items = [],
  eyebrow = 'Galeri',
  title = 'Suasana Lapangan KM7',
  description = 'Lihat detail lapangan dan suasana bermain melalui koleksi foto yang tersedia.',
  preview = false,
}: {
  items?: LandingMediaItem[];
  eyebrow?: string;
  title?: string;
  description?: string;
  preview?: boolean;
}) {
  const [active, setActive] = useState<number | null>(null);
  const reduceMotion = useReducedMotion();
  const gallery = (items.length > 0
    ? items.map((item) => ({ title: item.title, sub: item.subtitle || '', image: item.imageUrl, alt: item.altText || item.title }))
    : GALLERY.map((item) => ({ title: item.title, sub: item.sub, image: item.image, alt: item.title })))
    .filter((item) => preview || Boolean(item.image));

  useEffect(() => {
    if (active === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActive(null);
      if (event.key === 'ArrowRight') setActive((current) => current === null ? current : (current + 1) % gallery.length);
      if (event.key === 'ArrowLeft') setActive((current) => current === null ? current : (current - 1 + gallery.length) % gallery.length);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, gallery.length]);

  if (!gallery.length) return null;

  const count = gallery.length;
  const gridCols = count === 1 ? 'md:grid-cols-1' : count === 2 ? 'md:grid-cols-2' : 'md:grid-cols-12';
  const itemClass = (index: number) =>
    count === 1
      ? ''
      : count === 2
        ? 'md:col-span-1'
        : index === 0
          ? 'md:col-span-6 md:row-span-2'
          : 'md:col-span-3';
  const imageHeight = (index: number) =>
    count === 1
      ? 'h-[360px] md:h-[520px]'
      : count === 2
        ? 'h-[300px] md:h-[420px]'
        : index === 0
          ? 'h-[360px] md:h-full'
          : 'h-[220px]';

  return (
    <section id="galeri" className="scroll-mt-20 bg-[#F8F7F2] py-16 md:py-24">
      <div className="mx-auto max-w-[1240px] px-4 lg:px-6">
        <motion.div initial={reduceMotion ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.5, ease: [0.22, 1, 0.36, 1] }} className="flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-xl"><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#42834B]">{eyebrow}</p><h2 className="mt-4 text-4xl font-extrabold tracking-[-0.04em] text-[#252924] sm:text-5xl">{title}</h2></div>
          <p className="max-w-sm text-[15px] leading-relaxed text-[#667066]">{description}</p>
        </motion.div>

        <div className={`mt-10 grid gap-4 ${gridCols}`}>
          {gallery.map((g, index) => (
            <motion.button key={`${g.title}-${index}`} type="button" onClick={() => g.image && setActive(index)} initial={reduceMotion ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.42, delay: reduceMotion ? 0 : index * 0.07, ease: [0.22, 1, 0.36, 1] }} whileHover={reduceMotion ? undefined : { y: -3 }} className={`group relative overflow-hidden rounded-[22px] text-left outline-none ring-offset-4 transition focus:ring-2 focus:ring-[#42834B] ${itemClass(index)}`}>
              {g.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={g.image} alt={`${g.alt} — buka foto`} loading="lazy" className={`w-full object-cover transition duration-500 group-hover:scale-[1.035] ${imageHeight(index)}`} />
              ) : (
                <span className={`flex w-full flex-col items-center justify-center gap-2 bg-[#E8F0E9] text-[#52705C] ${imageHeight(index)}`}>
                  <span className="material-symbols-outlined text-3xl">add_photo_alternate</span>
                  <span className="text-[11px] font-bold">Gambar belum dipilih</span>
                </span>
              )}
              <span className="absolute inset-x-0 bottom-0 bg-[#142116]/70 p-4 text-white"><span className="block text-sm font-bold">{g.title}</span><span className="mt-0.5 block text-xs text-white/75">{g.sub}</span></span>
              {g.image && <span className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#35713E] opacity-0 transition group-hover:opacity-100"><span className="material-symbols-outlined text-[18px]">open_in_full</span></span>}
            </motion.button>
          ))}
        </div>
      </div>

      <AnimatePresence>
        {active !== null && gallery[active]?.image && (
          <motion.div initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reduceMotion ? undefined : { opacity: 0 }} transition={{ duration: reduceMotion ? 0 : 0.2 }} role="dialog" aria-modal="true" aria-label={`Foto ${gallery[active].title}`} className="fixed inset-0 z-[80] flex items-center justify-center bg-[#101710]/90 p-4" onClick={() => setActive(null)}>
            <motion.div initial={reduceMotion ? false : { opacity: 0, scale: 0.98, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={reduceMotion ? undefined : { opacity: 0, scale: 0.98, y: 8 }} transition={{ duration: reduceMotion ? 0 : 0.25, ease: [0.22, 1, 0.36, 1] }} className="relative max-h-full max-w-5xl" onClick={(event) => event.stopPropagation()}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={gallery[active].image} alt={gallery[active].alt} className="max-h-[78vh] max-w-full rounded-2xl object-contain" />
              <div className="mt-3 flex items-center justify-between text-white"><div><p className="font-bold">{gallery[active].title}</p><p className="text-sm text-white/70">{gallery[active].sub}</p></div><div className="flex gap-2"><button type="button" onClick={() => setActive((active - 1 + gallery.length) % gallery.length)} aria-label="Foto sebelumnya" className="rounded-full bg-white/15 p-2 hover:bg-white/25"><span className="material-symbols-outlined">arrow_back</span></button><button type="button" onClick={() => setActive((active + 1) % gallery.length)} aria-label="Foto berikutnya" className="rounded-full bg-white/15 p-2 hover:bg-white/25"><span className="material-symbols-outlined">arrow_forward</span></button><button type="button" onClick={() => setActive(null)} aria-label="Tutup galeri" className="rounded-full bg-white p-2 text-[#252924] hover:bg-[#EAF2E9]"><span className="material-symbols-outlined">close</span></button></div></div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
