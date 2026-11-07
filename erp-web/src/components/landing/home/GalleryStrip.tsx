'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { GALLERY } from '@/lib/landing-data';
import type { LandingMediaItem } from '@/lib/landing-cms';

/** Galeri & aktivitas — tiga kartu foto dengan keterangan (tema terang). */
export function GalleryStrip({ items = [] }: { items?: LandingMediaItem[] }) {
  const [active, setActive] = useState<number | null>(null);
  const reduceMotion = useReducedMotion();
  const gallery = items.length > 0
    ? items.map((item) => ({ title: item.title, sub: item.subtitle || '', image: item.imageUrl, alt: item.altText || item.title }))
    : GALLERY.map((item) => ({ title: item.title, sub: item.sub, image: item.image, alt: item.title }));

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

  return (
    <section id="galeri" className="scroll-mt-20 bg-[#F8F7F2] py-16 md:py-24">
      <div className="mx-auto max-w-[1240px] px-4 lg:px-6">
        <motion.div initial={reduceMotion ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.5, ease: [0.22, 1, 0.36, 1] }} className="flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-xl"><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#42834B]">Galeri</p><h2 className="mt-4 text-4xl font-extrabold tracking-[-0.04em] text-[#252924] sm:text-5xl">Suasana Lapangan KM7</h2></div>
          <p className="max-w-sm text-[15px] leading-relaxed text-[#667066]">Lihat detail lapangan dan suasana bermain melalui koleksi foto yang tersedia.</p>
        </motion.div>

        <div className="mt-10 grid gap-4 md:grid-cols-12">
          {gallery.map((g, index) => (
            <motion.button key={g.title} type="button" onClick={() => setActive(index)} initial={reduceMotion ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.42, delay: reduceMotion ? 0 : index * 0.07, ease: [0.22, 1, 0.36, 1] }} whileHover={reduceMotion ? undefined : { y: -3 }} className={`group relative overflow-hidden rounded-[22px] text-left outline-none ring-offset-4 transition focus:ring-2 focus:ring-[#42834B] ${index === 0 ? 'md:col-span-6 md:row-span-2' : 'md:col-span-3'}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={g.image} alt={`${g.alt} — buka foto`} loading="lazy" className={`w-full object-cover transition duration-500 group-hover:scale-[1.035] ${index === 0 ? 'h-[360px] md:h-full' : 'h-[220px]'}`} />
              <span className="absolute inset-x-0 bottom-0 bg-[#142116]/70 p-4 text-white"><span className="block text-sm font-bold">{g.title}</span><span className="mt-0.5 block text-xs text-white/75">{g.sub}</span></span>
              <span className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#35713E] opacity-0 transition group-hover:opacity-100"><span className="material-symbols-outlined text-[18px]">open_in_full</span></span>
            </motion.button>
          ))}
        </div>
      </div>

      <AnimatePresence>
      {active !== null && (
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
