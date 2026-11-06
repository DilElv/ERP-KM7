'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BRAND, NAV_LINKS } from '@/lib/landing-data';

/**
 * Header tetap dengan menu mobile, penanda halaman aktif, dan efek shadow
 * saat digulir. Semua tautan memakai rute halaman (bukan anchor `#`).
 */
export function Navbar() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Tutup menu mobile tiap kali berpindah halaman.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header
      className={`fixed top-0 w-full z-50 backdrop-blur-xl transition-shadow ${
        scrolled ? 'bg-[#081426]/95 shadow-[0_1px_10px_rgba(10,26,47,0.18)]' : 'bg-[#081426]'
      }`}
    >
      <div className="h-20 max-w-[1240px] mx-auto px-4 lg:px-6 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2 flex-shrink-0" aria-label="Beranda KM7 Minisoccer">
          <div className="p-1.5 bg-surface-container rounded-lg">
            <span className="material-symbols-outlined text-secondary">sports_soccer</span>
          </div>
          <div className="flex flex-col">
            <span className="text-lg font-bold text-on-surface tracking-tight leading-none">{BRAND.short}</span>
            <span className="text-[10px] text-secondary uppercase tracking-widest leading-none mt-0.5">
              {BRAND.arena}
            </span>
          </div>
        </Link>

        <nav className="hidden xl:flex items-center gap-6">
          <Link
            href="/"
            aria-current={pathname === '/' ? 'page' : undefined}
            className={`text-sm transition-colors ${
              pathname === '/' ? 'text-secondary font-semibold' : 'text-on-surface-variant hover:text-secondary'
            }`}
          >
            Beranda
          </Link>
          {NAV_LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={isActive(l.href) ? 'page' : undefined}
              className={`text-sm transition-colors ${
                isActive(l.href) ? 'text-secondary font-semibold' : 'text-on-surface-variant hover:text-secondary'
              }`}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-3 flex-shrink-0">
          <div className="hidden md:flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container-high">
            <span className="h-2 w-2 rounded-full bg-secondary animate-pulse" />
            <span className="text-[11px] text-secondary font-medium tracking-wide">Lapangan Buka Hari Ini</span>
          </div>
          <Link
            href="/login"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-outline-variant/30 text-on-surface-variant hover:text-secondary hover:border-secondary/40 text-sm font-medium transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">login</span>
            <span>Masuk</span>
          </Link>
          <Link
            href="/jadwal-tarif"
            className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-tertiary-container hover:bg-tertiary text-on-tertiary-container hover:text-on-tertiary text-sm font-semibold transition-all shadow-[0_4px_14px_rgba(124,56,0,0.35)]"
          >
            <span className="material-symbols-outlined text-[18px]">event_available</span>
            <span>Booking Lapangan</span>
          </Link>
          <button
            onClick={() => setOpen((v) => !v)}
            className="xl:hidden flex items-center justify-center h-10 w-10 rounded-lg bg-surface-container text-on-surface-variant hover:text-on-surface transition-colors"
            aria-label="Buka menu"
            aria-expanded={open}
          >
            <span className="material-symbols-outlined">{open ? 'close' : 'menu'}</span>
          </button>
        </div>
      </div>

      {open && (
        <div className="xl:hidden bg-surface-container-lowest/95 backdrop-blur-xl border-t border-outline-variant/20">
          <div className="max-w-[1240px] mx-auto px-4 py-4 flex flex-col gap-1">
            <Link
              href="/"
              onClick={() => setOpen(false)}
              className={`flex items-center gap-2 text-base py-2 transition-colors ${
                pathname === '/' ? 'text-secondary font-semibold' : 'text-on-surface-variant hover:text-secondary'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">home</span>
              <span>Beranda</span>
            </Link>
            {NAV_LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-2 text-base py-2 transition-colors ${
                  isActive(l.href) ? 'text-secondary font-semibold' : 'text-on-surface-variant hover:text-secondary'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">{l.icon}</span>
                <span>{l.label}</span>
              </Link>
            ))}

            <div className="mt-3 flex flex-col gap-2">
              <Link
                href="/login"
                onClick={() => setOpen(false)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-outline-variant/30 text-on-surface-variant text-sm font-medium"
              >
                <span className="material-symbols-outlined text-[18px]">login</span>
                <span>Masuk</span>
              </Link>
              <Link
                href="/jadwal-tarif"
                onClick={() => setOpen(false)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-tertiary-container text-on-tertiary-container text-sm font-semibold"
              >
                <span className="material-symbols-outlined text-[18px]">event_available</span>
                <span>Booking Lapangan</span>
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
