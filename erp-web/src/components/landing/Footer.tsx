 'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BRAND, CONTACT_WA, NAV_LINKS, OPERATING_HOURS } from '@/lib/landing-data';
import type { GlobalCms } from '@/lib/cms/global';

const SOCIAL = [
  { icon: 'photo_camera', href: BRAND.instagram, title: 'Instagram' },
  { icon: 'chat', href: CONTACT_WA, title: 'WhatsApp' },
];

/** Footer navy dengan brand, navigasi, kontak, dan jam operasional. */
export function Footer() {
  const [footerLinks, setFooterLinks] = useState(NAV_LINKS);
  const [global, setGlobal] = useState<GlobalCms | null>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  useEffect(() => {
    fetch('/api/v1/landing').then((response) => response.json()).then((data) => {
      setGlobal(data?.global || null);
      setLogoUrl(data?.logoUrl || null);
      const links = Array.isArray(data?.navigation) ? data.navigation.filter((item: { location?: string }) => item.location === 'FOOTER') : [];
      if (links.length) setFooterLinks(links.map((item: { label: string; href: string }) => ({ label: item.label, href: item.href })));
    }).catch(() => undefined);
  }, []);
  return (
    <footer className="w-full bg-[#08150D] text-white">
      <div className="mx-auto max-w-[1240px] px-4 py-14 lg:px-6 lg:py-[72px]">
        <div className="grid grid-cols-1 gap-11 border-b border-white/10 pb-11 md:grid-cols-12">
          <div className="space-y-5 md:col-span-5">
            <div className="flex items-center gap-2">
              <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-lg bg-white p-1">
                {logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logoUrl} alt="Logo KM7" className="h-full w-full object-contain" />
                ) : (
                  <span className="material-symbols-outlined text-[#12B886]">sports_soccer</span>
                )}
              </div>
              <div className="flex flex-col">
                <span className="text-lg font-bold leading-none tracking-tight text-white">
                  {global?.brandName || BRAND.short}
                </span>
                <span className="mt-0.5 text-[10px] uppercase leading-none tracking-widest text-[#12B886]">
                  {BRAND.arena}
                </span>
              </div>
            </div>

            <p className="max-w-sm text-sm leading-relaxed text-white/65">
              {global?.footerDescription || `Dikelola oleh ${BRAND.company}. Arena minisoccer premium di Serpong Utara dengan lapangan berkualitas dan fasilitas lengkap.`}
            </p>

            <div className="flex items-start gap-2.5 text-sm text-white/65">
              <span className="material-symbols-outlined mt-0.5 text-[18px] text-[#12B886]">
                location_on
              </span>
              <span className="leading-relaxed">{global?.address || BRAND.address}</span>
            </div>

            <div className="flex items-center gap-3">
              {SOCIAL.map(s => ({ ...s, href: (s.title === 'Instagram' ? global?.instagram : global?.whatsapp) || s.href })).map((s) => (
                <a
                  key={s.title}
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={s.title}
                  className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#12283F] text-white/70 transition-colors hover:bg-[#12B886] hover:text-[#04140E]"
                >
                  <span className="material-symbols-outlined text-[18px]">{s.icon}</span>
                </a>
              ))}
            </div>
          </div>

            <div className="space-y-4 md:col-span-3">
            <h4 className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/40">
              Navigasi
            </h4>
              <div className="flex flex-col gap-3">
                <Link href="/" className="text-sm text-white/70 transition-colors hover:text-[#B4E884]">
                Beranda
              </Link>
              {footerLinks.filter((l) => l.href !== '/').map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className="text-sm text-white/70 transition-colors hover:text-[#B4E884]"
                >
                  {l.label}
                </Link>
              ))}
            </div>
          </div>

          <div className="space-y-4 md:col-span-4">
            <h4 className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/40">
              Kontak &amp; Jam Operasional
            </h4>

            <div className="space-y-2.5">
              <a
                href={`tel:${global?.phone || '+' + BRAND.phoneRaw}`}
                className="flex items-center gap-2.5 text-sm text-white/70 transition-colors hover:text-[#B4E884]"
              >
                <span className="material-symbols-outlined text-[18px] text-[#12B886]">phone</span>
                {global?.phone || BRAND.phoneDisplay}
              </a>
              <a
                href={global?.whatsapp || CONTACT_WA}
                className="flex items-center gap-2.5 text-sm text-white/70 transition-colors hover:text-[#B4E884]"
              >
                <span className="material-symbols-outlined text-[18px] text-[#12B886]">chat</span>
                WhatsApp Resmi
              </a>
            </div>

            <div className="mt-2 space-y-2.5 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
              {global?.email && <p className="break-words text-sm">{global.email}</p>}
              {global?.mapsUrl && <Link href={global.mapsUrl} className="inline-flex min-h-11 items-center text-sm">Google Maps</Link>}
              {global?.operatingHours ? <p className="whitespace-pre-line text-sm">{global.operatingHours}</p> : OPERATING_HOURS.map((h) => (
                <div key={h.label} className="flex items-center justify-between gap-4">
                  <span className="text-[13px] text-white/50">{h.label}</span>
                  <span className="text-[13px] font-medium text-white/85">{h.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-7 flex flex-col items-center justify-between gap-2 sm:flex-row">
          <span className="text-xs text-white/40">
            © {new Date().getFullYear()} {BRAND.name} — {BRAND.company}. All rights reserved.
          </span>
          <span className="text-xs text-white/30">Serpong Utara, Tangerang Selatan</span>
        </div>
      </div>
    </footer>
  );
}
