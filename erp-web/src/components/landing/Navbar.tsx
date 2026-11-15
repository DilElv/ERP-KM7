'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { BRAND, NAV_LINKS } from '@/lib/landing-data';
import type { GlobalCms } from '@/lib/cms/global';

/**
 * Header tetap dengan menu mobile, penanda halaman aktif, dan efek shadow
 * saat digulir. Semua tautan memakai rute halaman (bukan anchor `#`).
 */
export function Navbar() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [global, setGlobal] = useState<GlobalCms | null>(null);
  const [headerLinks, setHeaderLinks] = useState(NAV_LINKS);
  const pathname = usePathname();
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    fetch('/api/v1/landing')
      .then((response) => response.json())
      .then((data) => {
        setLogoUrl(data?.logoUrl || null);
        setGlobal(data?.global || null);
        const links = Array.isArray(data?.navigation) ? data.navigation.filter((item: { location?: string }) => item.location === 'HEADER') : [];
        if (links.length) setHeaderLinks(links.map((item: { label: string; href: string }) => ({ label: item.label, href: item.href, icon: 'chevron_right' })));
      })
      .catch(() => setLogoUrl(null));
  }, []);

  // Tutup menu mobile tiap kali berpindah halaman.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const isHome = pathname === '/';
  const mobileLinks = headerLinks.some((link) => link.href === '/')
    ? headerLinks
    : [{ label: 'Beranda', href: '/', icon: 'home' }, ...headerLinks];

  return (
    <header
      className={`fixed top-0 w-full z-50 transition-all duration-200 ${
        isHome && !scrolled ? 'bg-transparent text-white' : 'border-b border-[#E3EBE6] bg-white/[0.92] text-[#10231B] shadow-[0_1px_18px_rgba(15,38,28,0.06)] backdrop-blur-xl'
      }`}
    >
      <div className="h-[76px] max-w-[1320px] mx-auto px-4 lg:px-6 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2 flex-shrink-0" aria-label="Beranda KM7 Minisoccer">
          <div className={`flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl shadow-sm ${isHome && !scrolled ? 'bg-white/15' : 'bg-[#E8F7F1]'}`}>
            {logoUrl ? <img src={logoUrl} alt="Logo KM7" className="h-full w-full object-contain p-1" /> : <span className="material-symbols-outlined text-[#42834B]">sports_soccer</span>}
          </div>
          <div className="flex flex-col">
            <span className="max-w-[160px] truncate text-lg font-bold tracking-tight leading-none">{global?.brandName || BRAND.short}</span>
            <span className={`text-[9px] uppercase tracking-[0.16em] leading-none mt-1 ${isHome && !scrolled ? 'text-white/75' : 'text-[#0B8A66]'}`}>
              {BRAND.arena}
            </span>
          </div>
        </Link>

        <nav className="hidden xl:flex items-center gap-1 rounded-full border border-transparent px-1 py-1">
           {headerLinks.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={`rounded-full px-3 py-2 text-sm font-semibold transition-colors ${isHome && !scrolled ? 'text-white/80 hover:bg-white/10 hover:text-white' : 'text-[#52635A] hover:bg-[#EAF7F0] hover:text-[#087A59]'}`}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-3 flex-shrink-0">
          <Link
            href={global?.bookingHref || '/jadwal-tarif'}
            className="hidden sm:inline-flex items-center gap-2 rounded-full bg-[#0B8A66] px-4 py-2.5 text-sm font-extrabold text-white transition hover:-translate-y-0.5 hover:bg-[#087354] hover:shadow-[0_12px_24px_rgba(11,138,102,0.22)]"
          >
            <span className="material-symbols-outlined text-[18px]">event_available</span>
            <span>{global?.bookingLabel || 'Booking Lapangan'}</span>
          </Link>
          <button
            onClick={() => setOpen((v) => !v)}
            className={`xl:hidden flex items-center justify-center h-10 w-10 rounded-lg transition-colors ${isHome && !scrolled ? 'bg-white/10 text-white hover:bg-white/20' : 'bg-[#EEF1EA] text-[#3B463C] hover:bg-[#E1E8DE]'}`}
            aria-label="Buka menu"
            aria-expanded={open}
          >
            <span className="material-symbols-outlined">{open ? 'close' : 'menu'}</span>
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
          transition={{ duration: reduceMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="xl:hidden max-h-[calc(100vh-5rem)] overflow-y-auto overscroll-contain border-t border-[#E1E5DF] bg-[#F8F7F2]/98 backdrop-blur-xl"
        >
          <div className="max-w-[1240px] mx-auto px-4 py-3 flex flex-col gap-1">
             {mobileLinks.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                aria-current={pathname === l.href ? 'page' : undefined}
                className={`flex items-center gap-3 rounded-xl px-2 py-2.5 text-base font-medium transition-colors ${
                  pathname === l.href
                    ? 'bg-[#EEF1EA] text-[#35713E]'
                    : 'text-[#4D574D] hover:bg-[#EEF1EA] hover:text-[#35713E]'
                }`}
              >
                <span className="material-symbols-outlined text-[20px] text-[#42834B]">{l.icon}</span>
                <span>{l.label}</span>
              </Link>
            ))}

            <div className="mt-3 flex flex-col gap-2 border-t border-[#E1E5DF] pt-3">
              <Link
                href="/login"
                onClick={() => setOpen(false)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full border border-[#D8DDD5] text-[#4D574D] text-sm font-medium"
              >
                <span className="material-symbols-outlined text-[18px]">login</span>
                <span>Masuk</span>
              </Link>
              <Link
                href="/#cek-jadwal"
                onClick={() => setOpen(false)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#42834B] text-white text-sm font-semibold"
              >
                <span className="material-symbols-outlined text-[18px]">event_available</span>
                <span>{global?.bookingLabel || 'Booking Lapangan'}</span>
              </Link>
            </div>
          </div>
        </motion.div>
      )}
      </AnimatePresence>
    </header>
  );
}
